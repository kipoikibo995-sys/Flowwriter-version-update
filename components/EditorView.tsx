import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Placeholder from '@tiptap/extension-placeholder';
import { useToast, useAlert } from '../contexts';
import EditorToolbar from './EditorToolbar';
import LoadingOverlay from './LoadingOverlay';
import ChatSidebar from './ChatSidebar';
import { generateAIContentStream, describeAIError } from '../services/aiService';
import { sanitizeFilename, cleanAndFormatHTML, downloadBlob, countWords, escapeHtml } from '../utils';
import { BOOK_THEMES, PLAN_LIMITS } from '../constants';
import { Chapter, FrontMatterItem, BackMatterItem, Metadata, Strategy } from '../types';
import { PAPER_SIZES, PaperSizeKey } from '../services/exportDocx.sizes';

interface EditorViewProps {
  chapters: Chapter[];
  updateContent: (id: string | number, content: string, type: 'chapter' | 'front' | 'back') => void;
  updateChapterMeta: (id: string | number, meta: Partial<Chapter>) => void;
  frontMatter: FrontMatterItem[];
  backMatter: BackMatterItem[];
  metadata: Metadata;
  strategy: Strategy;
  activeId: string | number | null;
  setActiveId: (id: string | number | null) => void;
  model: string;
  setActiveTab: (tab: string) => void;
  currentPlan: typeof PLAN_LIMITS.REGULAR;
}

const EditorView: React.FC<EditorViewProps> = ({ chapters, updateContent, updateChapterMeta, frontMatter, backMatter, metadata, strategy, activeId, setActiveId, model, setActiveTab, currentPlan }) => {
  const [isWriting, setIsWriting] = useState(false);
  const [selectedTheme, setSelectedTheme] = useState('classic');
  const [paperSize, setPaperSize] = useState<PaperSizeKey>("6x9");
  const [wordCount, setWordCount] = useState(500); 
  const [isZenMode, setIsZenMode] = useState(false);
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');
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
  const sameId = (a: any, b: any) => a != null && b != null && String(a) === String(b);
  const currentIndex = navList.findIndex(i => sameId(i.id, activeId));
  const prevItem = currentIndex > 0 ? navList[currentIndex - 1] : null;
  const nextItem = currentIndex < navList.length - 1 ? navList[currentIndex + 1] : null;

  // Keep the selection valid: pick the first chapter (or first section) when nothing is
  // selected or the selected item no longer exists (new outline, restored backup...).
  useEffect(() => {
      if (currentIndex !== -1) return;
      const first = safeChapters[0] || navList[0];
      if (first && !sameId(first.id, activeId)) setActiveId(first.id);
  }, [currentIndex, safeChapters, navList, activeId, setActiveId]);

  let activeItem: any = safeChapters.find(c => sameId(c.id, activeId));
  let type: 'chapter' | 'front' | 'back' = 'chapter';
  if (!activeItem) {
      activeItem = safeFront.find(f => sameId(f.id, activeId));
      type = activeItem ? 'front' : 'back';
      if(!activeItem) activeItem = safeBack.find(b => sameId(b.id, activeId));
  }

  const currentContent = activeItem ? activeItem.content : "";
  const currentTitle = activeItem ? (activeItem.title || activeItem.label) : "";

  // Update logic with debounce
  const debouncedUpdate = useCallback((html: string) => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      if (!activeId) return;
      setSaveState('saving');
      debounceTimerRef.current = setTimeout(() => {
          debounceTimerRef.current = null;
          updateContent(activeId, html, type);
          setSaveState('saved');
      }, 1500); // Auto-save after 1.5s of no typing
  }, [activeId, type, updateContent]);

  // Save immediately and drop any pending debounced save for the same item.
  const saveNow = (html: string) => {
      if (debounceTimerRef.current) { clearTimeout(debounceTimerRef.current); debounceTimerRef.current = null; }
      if (activeId && activeItem) updateContent(activeId, html, type);
      setSaveState('saved');
  };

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
       saveNow(editor.getHTML());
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
            editor.commands.setContent(currentContent, false);
        }
        
        // Reset scroll to absolute top
        if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = 0;
        }
    }
  }, [activeId, editor, !!activeItem]); 

  const handleBlur = () => {
       if (editor && !editor.isDestroyed) saveNow(editor.getHTML());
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
          showAlert("Configuration Error", "Your Gemini API key is missing or incorrect. Add it in Settings.", "error", settingsAction);
      } else {
          addToast("AI Error: " + describeAIError(e), "error");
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
              
              const chapterIndex = safeChapters.findIndex(c => sameId(c.id, activeId));
              const outline = safeChapters.map((c, i) => `${i + 1}. ${c.title}`).join('\n');
              const summary = type === 'chapter' ? (activeItem?.summary || '') : '';
              
              prompt = `
                Act as a Professional Author and Editor. 
                Book Title: "${metadata.title || 'Untitled'}"
                Topic: "${strategy?.topic || 'General Topic'}"
                Audience: "${strategy?.audience || 'General Audience'}"
                ${outline ? `Book Outline:\n${outline}\n` : ''}
                Current ${type === 'chapter' ? `Chapter (${chapterIndex + 1} of ${safeChapters.length})` : 'Section'}: "${currentTitle}"
                ${summary ? `What this chapter must cover: ${summary}` : ''}
                
                Task: Write the next ${targetWords} words of this chapter only. ${prev.trim() ? `Continue smoothly from: "...${prev}". Do not repeat what is already written.` : 'This is the start of the chapter, so open with a strong hook.'}
                Do not repeat the chapter title and do not cover material that belongs to other chapters.
                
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
      const originalHTML = editor.getHTML();
      
      setIsWriting(true);
      editor.setEditable(false); // LOCK INPUT

      try {
          const prompt = `Act as a professional Book Editor. Rewrite the following text to be more engaging and improve flow. Text: "${text}". Return only the rewritten text in HTML format.`;
          
          const stream = generateAIContentStream(prompt, model);
          
          const startPos = from;
          let accumulatedRaw = "";
          
          let endPos = to; // first chunk replaces the selected text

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
          
          if (!accumulatedRaw.trim()) {
              addToast("AI returned nothing. Your text was left unchanged.", "info");
              return;
          }
          const finalClean = cleanAndFormatHTML(accumulatedRaw);
          if (finalClean && finalClean !== accumulatedRaw) {
              editor.chain().focus().setTextSelection({ from: startPos, to: endPos }).insertContent(finalClean).run();
          }
          if (activeId) updateContent(activeId, editor.getHTML(), type); 
          addToast("Rewritten Text Replaced!", "success");
          
      } catch (e: any) { 
          // Put the original text back if the stream died half-way.
          if (editor.getHTML() !== originalHTML) editor.commands.setContent(originalHTML, false);
          handleGenAIError(e); 
      } finally {
          setIsWriting(false);
          editor.setEditable(true); // UNLOCK INPUT
      }
  };

  // --- EXPORT WORD (docx library is loaded on demand) ---
  const exportRealWord = async () => {
      if (isExporting) return;
      handleBlur();
      setIsExporting(true);
      addToast("Preparing Professional KDP Docx...", "info");
      try {
          const { buildBookDocx } = await import('../services/exportDocx');
          // Use the live editor content for the open item so nothing typed in the last second is lost.
          const live = editor && activeItem ? editor.getHTML() : null;
          const withLive = <T extends { id: string | number; content: string }>(list: T[]) =>
              live === null ? list : list.map(x => sameId(x.id, activeId) ? { ...x, content: live } : x);
          const blob = await buildBookDocx({
              metadata,
              frontMatter: withLive(safeFront),
              chapters: withLive(safeChapters),
              backMatter: withLive(safeBack),
              paperSize,
          });
          downloadBlob(blob, `${sanitizeFilename(metadata.title)}_KDP_Print_${paperSize}.docx`);
          addToast(`Exported ${paperSize} Print-Ready Docx!`, "success");
      } catch (e: any) {
          console.error(e);
          addToast("Export Error: " + e.message, "error");
      } finally {
          setIsExporting(false);
      }
  };

  const writeClipboard = async (html: string, okMessage: string) => {
      const plain = html.replace(/<\/(p|h[1-6]|li|div)>/gi, '\n').replace(/<[^>]+>/g, '').replace(/\n{3,}/g, '\n\n').trim();
      try {
          if (typeof ClipboardItem === 'undefined') throw new Error('no ClipboardItem');
          await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) })]);
          addToast(okMessage, "success");
      } catch {
          try { await navigator.clipboard.writeText(plain); addToast("Copied Text Only", "info"); }
          catch { addToast("Copy failed. Your browser blocked clipboard access.", "error"); }
      }
  };

  const copyChapter = () => {
      if (!editor || !activeItem) return;
      const heading = type === 'chapter' ? `<h1>${escapeHtml(currentTitle)}</h1>` : '';
      writeClipboard(heading + editor.getHTML(), "Section Copied!");
  };

  const copyAllContent = () => {
      handleBlur();
      let text = `<html><head><meta charset="utf-8"><style>${BOOK_THEMES[selectedTheme].css} h1, h2 { font-weight: bold; }</style></head><body>`;
      safeFront.filter(x=>x.enabled).forEach(x => text += `<div style="page-break-after:always">${x.content}</div><hr/>`);
      safeChapters.forEach(c => { text += `<h1>${escapeHtml(c.title)}</h1>${c.content}<hr/>`; });
      safeBack.filter(x=>x.enabled).forEach(x => text += `<div style="page-break-before:always">${x.content}</div>`);
      text += `</body></html>`;
      writeClipboard(text, "Full Book Copied (Rich Text)!");
  };

  const navigateTo = (item: any) => { handleBlur(); setActiveId(item.id); };

  const handleChatInsert = (text: string) => {
      if(editor) {
          editor.chain().focus().insertContent(text).run();
          if (activeId) updateContent(activeId, editor.getHTML(), type);
      }
  };

  return (
      <div className={`flex flex-col md:flex-row flex-1 min-h-0 w-full relative ${isZenMode ? 'fixed inset-0 z-[9999] bg-canvas' : ''}`}>
          {!isZenMode && (
              <div className="w-full md:w-64 bg-white border-r border-slate-100 flex flex-col h-1/4 md:h-full shrink-0 overflow-hidden z-30 relative">
                  <div className="p-4 border-b border-slate-100 font-bold text-forest uppercase tracking-widest text-xs flex justify-between"><span>Contents</span></div>
                  <div className="flex-1 overflow-y-auto p-2 space-y-1">
                      {safeFront.filter(x=>x.enabled).map(x => <button key={x.id} onClick={()=>{handleBlur(); setActiveId(x.id);}} className={`w-full text-left px-3 py-2 text-xs font-bold uppercase rounded ${sameId(activeId, x.id) ? 'bg-forest text-white' : 'text-gray-500'}`}>{x.label}</button>)}
                      <div className="border-t my-2"></div>
                      {safeChapters.map((c,i) => <button key={c.id} onClick={()=>{handleBlur(); setActiveId(c.id);}} className={`w-full text-left px-3 py-2 text-sm font-serif truncate rounded ${sameId(activeId, c.id) ? 'bg-orange text-white' : 'text-forest'}`}>{c.title}</button>)}
                      <div className="border-t my-2"></div>
                      {safeBack.filter(x=>x.enabled).map(x => <button key={x.id} onClick={()=>{handleBlur(); setActiveId(x.id);}} className={`w-full text-left px-3 py-2 text-xs font-bold uppercase rounded ${sameId(activeId, x.id) ? 'bg-forest text-white' : 'text-gray-500'}`}>{x.label}</button>)}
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
                          <button onClick={exportRealWord} disabled={isExporting} className="disabled:opacity-60 py-2 bg-blue-600 text-white border border-blue-700 rounded text-[10px] font-bold uppercase hover:bg-blue-500 transition-all flex items-center justify-center gap-2">
                              <i className="ph-bold ph-file-doc"></i> {isExporting ? 'Exporting...' : 'Export KDP Docx'}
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
                            onCopyChapter={copyChapter}
                            saveState={saveState}
                            liveWordCount={countWords(editor ? editor.getHTML() : currentContent)}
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