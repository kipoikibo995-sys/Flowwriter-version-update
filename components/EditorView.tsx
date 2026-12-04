import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import { useToast, useAlert } from '../contexts';
import EditorToolbar from './EditorToolbar';
import LoadingOverlay from './LoadingOverlay';
import ChatSidebar from './ChatSidebar';
import { generateAIContent, generateAIContentStream } from '../services/aiService';
import { sanitizeFilename, cleanAndFormatHTML } from '../utils'; 
import { BOOK_THEMES, PLAN_LIMITS } from '../constants';
import { Chapter, FrontMatterItem, BackMatterItem, Metadata, Strategy } from '../types';
import { Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType, SectionType, TableOfContents, UnderlineType, Header, Footer, PageNumber } from "docx";

interface EditorViewProps {
  chapters: Chapter[];
  updateContent: (id: string | number, content: string, type: 'chapter' | 'front' | 'back') => void;
  updateChapterMeta: (id: string | number, meta: Partial<Chapter>) => void;
  frontMatter: FrontMatterItem[];
  backMatter: BackMatterItem[];
  metadata: Metadata;
  strategy: Strategy;
  activeId: string | number | null;
  setActiveId: (id: string | number) => void;
  model: string;
  setActiveTab: (tab: string) => void;
  currentPlan: typeof PLAN_LIMITS.REGULAR;
}

// Helper for Docx conversion (1 inch = 1440 twips)
const convertInchesToTwip = (inches: number) => Math.round(inches * 1440);

const PAPER_SIZES = {
    "6x9": { width: convertInchesToTwip(6), height: convertInchesToTwip(9), name: "6 x 9 inch (Trade)" },
    "5x8": { width: convertInchesToTwip(5), height: convertInchesToTwip(8), name: "5 x 8 inch (Novel)" },
    "A5": { width: 8390, height: 11906, name: "A5 (148 x 210 mm)" },
    "A4": { width: 11906, height: 16838, name: "A4 (Standard)" }
};

// Helper function to convert HTML string to Docx Paragraphs
const parseHtmlToDocx = (html: string): Paragraph[] => {
    if (!html) return [];
    
    // Create a temporary container
    const tempDiv = document.createElement('div');
    tempDiv.innerHTML = html;
    
    const pars: Paragraph[] = [];
    
    // Recursive function to extract TextRuns with styling
    const getRuns = (node: Node, styles: { bold?: boolean; italics?: boolean; underline?: boolean } = {}): TextRun[] => {
        const runs: TextRun[] = [];
        node.childNodes.forEach((child) => {
            if (child.nodeType === Node.TEXT_NODE) {
                 if (child.textContent) {
                     runs.push(new TextRun({
                         text: child.textContent,
                         bold: styles.bold,
                         italics: styles.italics,
                         underline: styles.underline ? { type: UnderlineType.SINGLE } : undefined
                     }));
                 }
            } else if (child.nodeType === Node.ELEMENT_NODE) {
                const el = child as HTMLElement;
                const tag = el.tagName.toLowerCase();
                const newStyles = { ...styles };
                if (tag === 'b' || tag === 'strong') newStyles.bold = true;
                if (tag === 'i' || tag === 'em') newStyles.italics = true;
                if (tag === 'u') newStyles.underline = true;
                
                runs.push(...getRuns(el, newStyles));
            }
        });
        return runs;
    };

    // If root only contains text without P tags, wrap it.
    if (tempDiv.children.length === 0 && tempDiv.textContent?.trim()) {
        pars.push(new Paragraph({ children: getRuns(tempDiv) }));
        return pars;
    }

    Array.from(tempDiv.children).forEach((child) => {
        const el = child as HTMLElement;
        const tag = el.tagName.toLowerCase();

        if (['h1','h2','h3','h4','h5','h6'].includes(tag)) {
            const level = tag === 'h1' ? HeadingLevel.HEADING_1 :
                          tag === 'h2' ? HeadingLevel.HEADING_2 :
                          tag === 'h3' ? HeadingLevel.HEADING_3 :
                          HeadingLevel.HEADING_4;
            pars.push(new Paragraph({
                text: el.textContent || "",
                heading: level,
                spacing: { before: 240, after: 120 }
            }));
        } else if (tag === 'p' || tag === 'div') {
            pars.push(new Paragraph({
                children: getRuns(el),
                spacing: { line: 360, after: 200 }
            }));
        } else if (tag === 'ul' || tag === 'ol') {
            Array.from(el.children).forEach((li) => {
                pars.push(new Paragraph({
                    children: getRuns(li),
                    bullet: { level: 0 }
                }));
            });
        }
    });

    return pars;
};

const EditorView: React.FC<EditorViewProps> = ({ chapters, updateContent, updateChapterMeta, frontMatter, backMatter, metadata, strategy, activeId, setActiveId, model, setActiveTab, currentPlan }) => {
  const [isWriting, setIsWriting] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState('classic');
  const [paperSize, setPaperSize] = useState<keyof typeof PAPER_SIZES>("6x9");
  const [wordCount, setWordCount] = useState(500); 
  const [isZenMode, setIsZenMode] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const { addToast } = useToast();
  const { showAlert } = useAlert();
  
  // Max words allowed per click based on plan
  const maxWordsLimit = currentPlan.maxWordsPerClick;

  // Refs
  const debounceTimerRef = useRef<any>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const safeChapters = chapters || [];
  const safeFront = frontMatter || [];
  const safeBack = backMatter || [];

  const navList = [...safeFront.filter(i=>i.enabled), ...safeChapters, ...safeBack.filter(i=>i.enabled)];
  const currentIndex = navList.findIndex(i => i.id === activeId);
  const prevItem = currentIndex > 0 ? navList[currentIndex - 1] : null;
  const nextItem = currentIndex < navList.length - 1 ? navList[currentIndex + 1] : null;

  useEffect(() => { if (!activeId && safeChapters.length) setActiveId(safeChapters[0].id); }, [safeChapters, activeId, setActiveId]);

  let activeItem: any = safeChapters.find(c => c.id === activeId);
  let type: 'chapter' | 'front' | 'back' = 'chapter';
  if (!activeItem) {
      activeItem = safeFront.find(f => f.id === activeId);
      type = activeItem ? 'front' : 'back';
      if(!activeItem) activeItem = safeBack.find(b => b.id === activeId);
  }

  const currentContent = activeItem ? activeItem.content : "";
  const currentTitle = activeItem ? (activeItem.title || activeItem.label) : "";

  // Update logic with debounce
  const debouncedUpdate = useCallback((html: string) => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
          if (activeId) updateContent(activeId, html, type);
      }, 1500); // Auto-save after 1.5s of no typing
  }, [activeId, type, updateContent]);

  // Use Memo to prevent duplicate extension initialization in Strict Mode
  const extensions = useMemo(() => [
    StarterKit,
    Underline,
    Placeholder.configure({
      placeholder: 'Start writing your bestseller here...',
    }),
  ], []);

  // --- TIPTAP EDITOR INITIALIZATION ---
  const editor = useEditor({
    extensions: extensions,
    content: currentContent,
    onUpdate: ({ editor }) => {
        debouncedUpdate(editor.getHTML());
    },
    onBlur: ({ editor }) => {
       if (activeId) updateContent(activeId, editor.getHTML(), type);
    },
    editorProps: {
        attributes: {
            class: 'ProseMirror focus:outline-none',
        },
    }
  });

  // Sync content when activeId changes
  useEffect(() => {
    if (editor && !editor.isDestroyed && activeId) {
        // Prevent recursive updates if content is identical
        if (editor.getHTML() !== currentContent) {
            editor.commands.setContent(currentContent);
        }
        
        // Reset scroll to absolute top
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0;
        }
    }
  }, [activeId, editor]); 

  const handleBlur = () => {
       if (editor && activeId) updateContent(activeId, editor.getHTML(), type);
  };

  const handleGenAIError = (e: any) => {
      setIsWriting(false);
      // Unlock editor on error
      if (editor) editor.setEditable(true);
      
      const settingsAction = [{ label: "Go to Settings", onClick: () => setActiveTab('settings'), primary: true }];
      
      if (e.message === "QUOTA_EXCEEDED") {
          showAlert(
              "Quota Limit Reached", 
              "Your API Key is valid, but you have exceeded the free tier usage limits.\n\nOption 1: Wait. Free quotas often reset every minute or daily.\nOption 2: Upgrade. You can enable billing on your Google Cloud project to increase limits (please review Google's API pricing and policies beforehand).", 
              "error", 
              settingsAction
          );
      } else if (e.message === "INVALID_API_KEY" || e.message === "API_KEY_MISSING") {
          showAlert("Configuration Error", "The environment API Key is missing or incorrect.", "error", settingsAction);
      } else {
          addToast("AI Error: " + e.message, "error");
      }
  };

  const handleAIWrite = async () => {
      if (!editor) return;
      
      // CHECK PLAN LIMITS
      if (type === 'chapter' && activeId) {
          // Use String conversion to find the correct chapter even if ID types differ
          const currentChapter = safeChapters.find(c => String(c.id) === String(activeId));
          
          if (currentChapter) {
              const count = currentChapter.aiGenerationCount || 0;
              // Regular & Pro = 1 limit. Premium = 3 limits.
              const limit = currentPlan.id === 'premium' ? 3 : 1;

              if (count >= limit) {
                  const planName = currentPlan.name;
                  showAlert(
                      "Generation Limit Reached", 
                      `You are using the ${planName}.\nThis plan allows ${limit} AI generation(s) per chapter.\n\n${currentPlan.id !== 'premium' ? 'Please upgrade to Premium for extended writing capabilities.' : 'You have used your 3 edits for this chapter.'}`,
                      "warning",
                      [{ label: "Upgrade Plan", onClick: () => setActiveTab('settings'), primary: true }]
                  );
                  return;
              }
          }
      }
      
      setIsWriting(true);
      editor.setEditable(false); // LOCK INPUT
      
      const targetWords = Math.min(maxWordsLimit, Math.max(100, wordCount));
      
      try {
          // LOGIC BRANCHING FOR SPECIAL PAGES
          let prompt = "";
          
          if (activeId === 'titlePage') {
             prompt = `
                Act as a Professional Book Designer.
                Book Title: "${metadata.title}"
                Author: "${metadata.author}"
                Topic: "${strategy?.topic || 'General'}"

                Task: Create a standard, elegant Title Page in HTML.
                Requirements:
                1. <h1> Title (Center aligned).
                2. <h2> Subtitle (Catchy, based on topic, Center aligned).
                3. <p> "By ${metadata.author}" (Center aligned).
                4. No other text. Return ONLY valid HTML.
             `;
          } else if (activeId === 'copyright') {
             const year = new Date().getFullYear();
             prompt = `
                Act as a Publishing Specialist.
                Author: "${metadata.author}"
                Topic: "${strategy?.topic || 'General'}"
                Year: ${year}

                Task: Write a Copyright Page.
                Requirements:
                1. "Copyright © ${year} by ${metadata.author}".
                2. "All rights reserved."
                3. A disclaimer relevant to "${strategy?.topic}" (e.g. for informational purposes only).
                4. Format with <p> tags, text-align center.
                5. Return ONLY valid HTML.
             `;
          } else if (activeId === 'toc') {
             const list = safeChapters.map((c, i) => `Chapter ${i+1}: ${c.title}`).join('\n');
             prompt = `
                Act as a Typesetter.
                Task: Format this list of chapters into an HTML Table of Contents.
                
                Chapters:
                ${list}

                Requirements:
                1. <h2>Table of Contents</h2>.
                2. Use <ul> and <li> tags.
                3. Do NOT invent chapters. Use exactly the list above.
                4. Return ONLY valid HTML.
             `;
          } else if (activeId === 'aboutAuthor') {
             prompt = `
                Act as a Publicist.
                Author: "${metadata.author}"
                Topic: "${strategy?.topic}"

                Task: Write a professional "About the Author" bio (3rd person).
                Requirements:
                1. Establish authority on the topic.
                2. Friendly but professional tone.
                3. <h2>About the Author</h2>.
                4. Max 200 words.
                5. Return ONLY valid HTML.
             `;
          } else {
              // STANDARD CHAPTER WRITING LOGIC
              const fullText = editor.getText();
              const prev = fullText.slice(-1000) || ''; 
              
              prompt = `
                Act as a Professional Author and Editor. 
                Topic: "${strategy?.topic || 'General Topic'}"
                Audience: "${strategy?.audience || 'General Audience'}"
                Current Chapter: "${currentTitle}"
                
                Task: Write the next ${targetWords} words. Continue smoothly from: "...${prev}".
                
                FORMATTING RULES (STRICT):
                1. Use <h2> for subheadings.
                2. Use <p> for paragraphs. 
                3. Use <ul><li> for unordered lists. 
                4. IMPORTANT: Do NOT produce empty list items.
                5. Do NOT produce empty paragraphs.
                6. Return ONLY valid HTML.
              `;
          }
          
          const stream = generateAIContentStream(prompt, model);
          
          const startPos = editor.state.selection.from;
          let accumulatedRaw = "";
          let endPos = startPos;

          // Streaming Loop
          for await (const chunk of stream) {
              accumulatedRaw += chunk;
              
              // [KDP FIX] Clean stream to prevent "Invalid content for node listItem"
              // Remove empty list structures that might cause schema errors
              const safeChunk = accumulatedRaw
                  .replace(/<li>\s*<\/li>/gi, "")
                  .replace(/<ul>\s*<\/ul>/gi, "")
                  .replace(/<ol>\s*<\/ol>/gi, "");
              
              editor.chain().focus().setTextSelection({ from: startPos, to: endPos }).run();
              
              // Wrap in try-catch to prevent app crash if AI sends weird partial HTML during stream
              try {
                  if (safeChunk) {
                      editor.commands.insertContent(safeChunk);
                  }
              } catch (e) {
                  // Ignore schema errors during streaming updates (e.g., partial tags)
                  // The stream will eventually complete with valid HTML
              }
              
              endPos = editor.state.selection.to;
              
              if (scrollContainerRef.current) {
                const bottom = scrollContainerRef.current.scrollHeight;
                if (bottom - scrollContainerRef.current.scrollTop < 1000) {
                     scrollContainerRef.current.scrollTop = bottom;
                }
              }
          }

          // Cleanup
          const finalClean = cleanAndFormatHTML(accumulatedRaw);
          if (finalClean !== accumulatedRaw) {
             editor.chain().focus().setTextSelection({ from: startPos, to: endPos }).insertContent(finalClean).run();
          }

          if (activeId) {
              updateContent(activeId, editor.getHTML(), type);
              
              // Increment Usage Count on Success
              if (type === 'chapter') {
                  const currentChapter = safeChapters.find(c => String(c.id) === String(activeId));
                  if (currentChapter) {
                      updateChapterMeta(activeId, { aiGenerationCount: (currentChapter.aiGenerationCount || 0) + 1 });
                  }
              }
          }
          
      } catch(e: any) { 
          handleGenAIError(e); 
      } finally {
          setIsWriting(false);
          editor.setEditable(true); // UNLOCK INPUT
          // Re-focus editor to let user continue
          editor.commands.focus();
      }
  };

  const handleRewrite = async () => {
      if (!editor) return;
      
      const { from, to, empty } = editor.state.selection;
      if (empty) return addToast("Please highlight text to rewrite", "info");

      const text = editor.state.doc.textBetween(from, to, ' ');
      
      setIsWriting(true);
      editor.setEditable(false); // LOCK INPUT

      try {
          const prompt = `Act as a professional Book Editor. Rewrite the following text to be more engaging and improve flow. Text: "${text}". Return only the rewritten text in HTML format.`;
          
          const stream = generateAIContentStream(prompt, model);
          
          const startPos = from;
          let accumulatedRaw = "";
          
          editor.commands.deleteSelection();
          let endPos = startPos; 

          for await (const chunk of stream) {
              accumulatedRaw += chunk;
              
              // [KDP FIX] Apply same safety for rewrite stream
              const safeChunk = accumulatedRaw
                  .replace(/<li>\s*<\/li>/gi, "")
                  .replace(/<ul>\s*<\/ul>/gi, "")
                  .replace(/<ol>\s*<\/ol>/gi, "");

              editor.chain().focus().setTextSelection({ from: startPos, to: endPos }).run();
              try {
                  editor.commands.insertContent(safeChunk);
              } catch (e) {}
              endPos = editor.state.selection.to;
          }
          
          if (activeId) updateContent(activeId, editor.getHTML(), type); 
          addToast("Rewritten Text Replaced!", "success");
          
      } catch (e: any) { 
          handleGenAIError(e); 
      } finally {
          setIsWriting(false);
          editor.setEditable(true); // UNLOCK INPUT
      }
  };

  // --- EXPORT WORD (DOCX via docx library) ---
  const exportRealWord = async () => {
      addToast("Preparing Professional KDP Docx...", "info");
      // ... (Same export logic as before) ...
      const size = PAPER_SIZES[paperSize];
      const sections: any[] = [];

      safeFront.filter(x => x.enabled).forEach(x => {
        if(x.id === 'toc') {
            sections.push({
                properties: { type: SectionType.NEXT_PAGE, page: { size: { width: size.width, height: size.height } } },
                children: [
                    new Paragraph({ text: "Table of Contents", heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, spacing: { after: 400 } }),
                    new TableOfContents("Summary", { hyperlink: true, headingStyleRange: "1-5" }),
                ],
            });
        } else {
            sections.push({ properties: { type: SectionType.NEXT_PAGE, page: { size: { width: size.width, height: size.height } } }, children: parseHtmlToDocx(x.content) });
        }
      });

      const chapterChildren: any[] = [];
      safeChapters.forEach((c) => {
         chapterChildren.push(new Paragraph({ text: c.title, heading: HeadingLevel.HEADING_1, pageBreakBefore: true, alignment: AlignmentType.CENTER, spacing: { before: 800, after: 400 } }));
         chapterChildren.push(...parseHtmlToDocx(c.content));
      });

      sections.push({
          properties: {
              type: SectionType.NEXT_PAGE,
              page: { size: { width: size.width, height: size.height }, margins: { top: convertInchesToTwip(0.75), bottom: convertInchesToTwip(0.75), left: convertInchesToTwip(0.75), right: convertInchesToTwip(0.5), mirrorMargins: true } },
          },
          headers: {
              default: new Header({ children: [new Paragraph({ children: [new TextRun({ text: metadata.title, italics: true })], alignment: AlignmentType.CENTER })] }),
              even: new Header({ children: [new Paragraph({ children: [new TextRun({ text: metadata.author, bold: true })], alignment: AlignmentType.CENTER })] })
          },
          footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT] })] })] }) },
          children: chapterChildren
      });

      const doc = new Document({ creator: "Flowwriter", title: metadata.title, description: "Generated by Flowwriter", styles: { paragraphStyles: [{ id: "Normal", name: "Normal", run: { font: "Merriweather", size: 24 }, paragraph: { spacing: { line: 360 } } }] }, sections: sections });

      try {
          const blob = await Packer.toBlob(doc);
          if (window.saveAs) { window.saveAs(blob, `${sanitizeFilename(metadata.title)}_KDP_Print_${paperSize}.docx`); addToast(`Exported ${paperSize} Print-Ready Docx!`, "success");
          } else { try { const FileSaver = await import('file-saver'); FileSaver.saveAs(blob, `${sanitizeFilename(metadata.title)}_KDP_Print_${paperSize}.docx`); addToast(`Exported ${paperSize} Print-Ready Docx!`, "success"); } catch (err) { addToast("Error: FileSaver library not found.", "error"); } }
      } catch (e: any) { console.error(e); addToast("Export Error: " + e.message, "error"); }
  };

  const copyAllContent = () => {
      let text = `<html><head><meta charset="utf-8"><style>${BOOK_THEMES[selectedTheme].css} body { font-family: 'Times New Roman', serif; } h1, h2 { font-weight: bold; }</style></head><body><h1 style="text-align:center">${metadata.title}</h1><p style="text-align:center">by ${metadata.author}</p><hr/>`;
      safeFront.filter(x=>x.enabled).forEach(x => text += `<div style="page-break-after:always">${x.content}</div><hr/>`);
      safeChapters.forEach(c => { text += `<h2>${c.title}</h2>${c.content}<hr/>`; });
      safeBack.filter(x=>x.enabled).forEach(x => text += `<div style="page-break-before:always">${x.content}</div>`);
      text += `</body></html>`;
      try { const blobHtml = new Blob([text], { type: "text/html" }); const blobText = new Blob([text.replace(/<[^>]+>/g, '\n')], { type: "text/plain" }); const item = new ClipboardItem({ "text/html": blobHtml, "text/plain": blobText }); navigator.clipboard.write([item]).then(() => addToast("Full Book Copied (Rich Text)!", "success")); } catch (e) { navigator.clipboard.writeText(text.replace(/<[^>]+>/g, '\n')).then(() => addToast("Copied Text Only", "info")); }
  };

  const navigateTo = (item: any) => { handleBlur(); setActiveId(item.id); };

  const handleChatInsert = (text: string) => {
      if(editor) {
          editor.chain().focus().insertContent(text).run();
          updateContent(activeId!, editor.getHTML(), type);
      }
  };

  return (
      <div className={`flex flex-col md:flex-row flex-1 min-h-0 w-full relative ${isZenMode ? 'fixed inset-0 z-[9999] bg-canvas' : ''}`}>
          {!isZenMode && (
              <div className="w-full md:w-64 bg-white border-r border-slate-100 flex flex-col h-1/4 md:h-full shrink-0 overflow-hidden z-30 relative">
                  <div className="p-4 border-b border-slate-100 font-bold text-forest uppercase tracking-widest text-xs flex justify-between"><span>Contents</span></div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-1">
                      {safeFront.filter(x=>x.enabled).map(x => <button key={x.id} onClick={()=>{handleBlur(); setActiveId(x.id);}} className={`w-full text-left px-3 py-2 text-xs font-bold uppercase rounded ${activeId===x.id ? 'bg-forest text-white' : 'text-gray-500'}`}>{x.label}</button>)}
                      <div className="border-t my-2"></div>
                      {safeChapters.map((c,i) => <button key={c.id} onClick={()=>{handleBlur(); setActiveId(c.id);}} className={`w-full text-left px-3 py-2 text-sm font-serif truncate rounded ${activeId===c.id ? 'bg-orange text-white' : 'text-forest'}`}>{c.title}</button>)}
                      <div className="border-t my-2"></div>
                      {safeBack.filter(x=>x.enabled).map(x => <button key={x.id} onClick={()=>{handleBlur(); setActiveId(x.id);}} className={`w-full text-left px-3 py-2 text-xs font-bold uppercase rounded ${activeId===x.id ? 'bg-forest text-white' : 'text-gray-500'}`}>{x.label}</button>)}
                  </div>
                  
                  <div className="p-4 bg-gray-50 border-t border-slate-200 space-y-2">
                      <label className="block text-[10px] font-bold uppercase tracking-widest text-forest/40">Export Options</label>
                      <select value={selectedTheme} onChange={e => setSelectedTheme(e.target.value)} className="w-full p-2 bg-white rounded border border-gray-200 text-sm font-bold text-forest mb-1">
                          {Object.entries(BOOK_THEMES).map(([key, val]) => <option key={key} value={key}>{val.name}</option>)}
                      </select>

                      <label className="block text-[10px] font-bold uppercase tracking-widest text-forest/40 mt-2">Trim Size (KDP)</label>
                      <select value={paperSize} onChange={e => setPaperSize(e.target.value as any)} className="w-full p-2 bg-white rounded border border-gray-200 text-sm font-bold text-forest mb-1">
                          {Object.entries(PAPER_SIZES).map(([key, val]) => <option key={key} value={key}>{val.name}</option>)}
                      </select>
                      
                      <div className="grid grid-cols-1 gap-2 mt-2">
                          <button onClick={exportRealWord} className="py-2 bg-blue-600 text-white border border-blue-700 rounded text-[10px] font-bold uppercase hover:bg-blue-500 transition-all flex items-center justify-center gap-2">
                              <i className="ph-bold ph-file-doc"></i> Export KDP Docx
                          </button>
                      </div>

                      <button onClick={copyAllContent} className="w-full py-2 bg-orange/10 text-orange border border-orange/20 rounded text-[10px] font-bold uppercase hover:bg-orange hover:text-white transition-all">Copy Full Book</button>
                  </div>
              </div>
          )}

          {/* MAIN EDITOR AREA - Ensure min-w-0 on flex child */}
          {/* FIX: Removed h-full, added min-h-0 to allow flex-1 to work correctly in column mode (mobile) without overflowing */}
          <div className="flex-1 bg-gray-200 relative flex flex-row overflow-hidden min-h-0 z-0 min-w-0">
            {/* Editor Column: Contains Fixed Toolbar + Scrolling Paper */}
            {/* UPDATED: Wrapper is flex-1 relative, inner is absolute inset-0 to prevent flex growth issues */}
            <div className="flex-1 relative min-w-0 z-40">
                <div className="absolute inset-0 flex flex-col overflow-hidden">
                
                    {/* 1. FIXED TOOLBAR CONTAINER - FLEX-NONE and Z-INDEX 100 */}
                    <div className="w-full flex-none flex justify-center p-4 z-[100] shrink-0 bg-gray-100 border-b border-gray-200 shadow-md relative min-h-[80px]">
                        <EditorToolbar 
                            editor={editor}
                            onCopyChapter={() => {}} 
                            wordCount={wordCount}
                            setWordCount={(val) => setWordCount(Math.min(maxWordsLimit, val))}
                            onRewrite={handleRewrite}
                            isZenMode={isZenMode}
                            toggleZenMode={() => setIsZenMode(!isZenMode)}
                            maxWordsLimit={maxWordsLimit}
                            isChatOpen={isChatOpen}
                            toggleChat={() => setIsChatOpen(!isChatOpen)}
                        />
                    </div>

                    {/* 2. SCROLLABLE PAPER AREA */}
                    <div ref={scrollContainerRef} className="flex-1 overflow-y-auto flex justify-center scroll-smooth p-8 md:p-12 relative z-0">
                        <div className={`relative w-full max-w-4xl pb-32 ${isZenMode ? 'mt-0 min-h-screen' : ''}`}>
                            <div className="bg-white">
                                <div className="wf-editor-content">
                                    {/* DISPLAY TITLE AT TOP OF PAGE */}
                                    {type === 'chapter' && (
                                        <div className="mb-8 border-b border-gray-100 pb-4">
                                            <h1 className="font-serif text-4xl text-center text-gray-800 leading-tight">{currentTitle}</h1>
                                        </div>
                                    )}
                                    {type !== 'chapter' && (
                                        <div className="mb-8 border-b border-gray-100 pb-4">
                                            <h1 className="font-serif text-3xl text-center text-gray-500 uppercase tracking-widest">{currentTitle}</h1>
                                        </div>
                                    )}

                                    {type !== 'chapter' && (
                                        <div className="bg-orange/5 border-l-4 border-orange p-4 mb-8 text-sm text-orange-800">
                                            <strong>Note:</strong> This is a front/back matter section. Standard paragraph indentation rules do not apply here for maximum flexibility.
                                        </div>
                                    )}
                                    <EditorContent editor={editor} />
                                </div>
                            </div>
                            
                            <div className="flex justify-between items-center mt-6">
                                {prevItem ? (
                                    <button onClick={() => navigateTo(prevItem)} className="flex items-center gap-2 text-forest/60 hover:text-orange transition-colors font-bold text-sm uppercase tracking-widest">
                                        <i className="ph-bold ph-arrow-left"></i> Previous
                                    </button>
                                ) : <div></div>}
                                
                                {nextItem ? (
                                    <button onClick={() => navigateTo(nextItem)} className="flex items-center gap-2 bg-forest/5 hover:bg-forest hover:text-white text-forest px-6 py-3 rounded-xl transition-all font-bold text-sm uppercase tracking-widest">
                                        Next: {'title' in nextItem ? nextItem.title : nextItem.label} <i className="ph-bold ph-arrow-right"></i>
                                    </button>
                                ) : (
                                    <button className="flex items-center gap-2 bg-orange text-white px-6 py-3 rounded-xl opacity-50 cursor-not-allowed font-bold text-sm uppercase tracking-widest">
                                        End of Book
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* CHAT SIDEBAR INTEGRATION */}
            <ChatSidebar 
                isOpen={isChatOpen}
                onClose={() => setIsChatOpen(false)}
                currentContent={editor ? editor.getText().slice(-5000) : ''}
                onInsert={handleChatInsert}
                model={model}
                onOpenSettings={() => setActiveTab('settings')}
            />

             {!isZenMode && (
                 <button onClick={handleAIWrite} disabled={isWriting} className={`fixed bottom-8 right-8 w-14 h-14 rounded-full shadow-xl flex items-center justify-center transition-all z-50 ${isWriting ? 'bg-orange animate-pulse cursor-wait' : 'bg-orange text-white hover:scale-110'}`}>
                    {isWriting ? <i className="ph-bold ph-dots-three text-white text-xl"></i> : <i className="ph-fill ph-pen-nib"></i>}
                 </button>
             )}
          </div>
      </div>
  );
};

export default EditorView;