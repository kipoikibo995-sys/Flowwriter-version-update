import React from 'react';
import { Editor } from '@tiptap/react';

interface EditorToolbarProps {
  editor: Editor | null;
  onCopyChapter: () => void;
  wordCount: number;
  setWordCount: (count: number) => void;
  onRewrite: () => void;
  isZenMode: boolean;
  toggleZenMode: () => void;
  maxWordsLimit: number;
  isChatOpen: boolean;
  toggleChat: () => void;
  saveState: 'saved' | 'saving';
  liveWordCount: number;
}

const EditorToolbar: React.FC<EditorToolbarProps> = ({ editor, onCopyChapter, wordCount, setWordCount, onRewrite, isZenMode, toggleZenMode, maxWordsLimit, isChatOpen, toggleChat, saveState, liveWordCount }) => {
  // Always render to prevent layout shift. Check if editor is ready.
  // [CRITICAL FIX] Ensure editor.view exists to avoid "view is not available" error during initialization
  const isReady = !!editor && !editor.isDestroyed && !!editor.view;
  
  // Safe helper to check active state
  const isActive = (name: string, opts?: any) => {
      if (!isReady || !editor) return false;
      try {
          return editor.isActive(name, opts);
      } catch {
          return false;
      }
  };

  return (
      <div className={`wf-editor-toolbar flex flex-nowrap overflow-x-auto no-scrollbar justify-between items-center p-2 bg-gray-50 rounded-xl border border-gray-200 shadow-md gap-2 w-full transition-opacity duration-300 ${isReady ? 'opacity-100 pointer-events-auto' : 'opacity-50 pointer-events-none'}`}>
          <div className="flex gap-1 shrink-0">
              <button 
                  onClick={(e) => { e.preventDefault(); editor?.chain().focus().toggleBold().run(); }} 
                  className={`w-8 h-8 rounded transition-all flex items-center justify-center ${isActive('bold') ? 'bg-forest text-white shadow' : 'hover:bg-white hover:text-orange text-forest/60'}`} 
                  title="Bold"
              >
                  <i className="ph-bold ph-text-b"></i>
              </button>
              
              <button 
                  onClick={(e) => { e.preventDefault(); editor?.chain().focus().toggleItalic().run(); }} 
                  className={`w-8 h-8 rounded transition-all flex items-center justify-center ${isActive('italic') ? 'bg-forest text-white shadow' : 'hover:bg-white hover:text-orange text-forest/60'}`} 
                  title="Italic"
              >
                  <i className="ph-bold ph-text-italic"></i>
              </button>

              <button 
                  onClick={(e) => { e.preventDefault(); editor?.chain().focus().toggleUnderline().run(); }} 
                  className={`w-8 h-8 rounded transition-all flex items-center justify-center ${isActive('underline') ? 'bg-forest text-white shadow' : 'hover:bg-white hover:text-orange text-forest/60'}`} 
                  title="Underline"
              >
                  <i className="ph-bold ph-text-underline"></i>
              </button>

              <div className="w-px h-6 bg-gray-300 mx-1"></div>

              <button 
                  onClick={(e) => { e.preventDefault(); editor?.chain().focus().toggleHeading({ level: 2 }).run(); }} 
                  className={`w-8 h-8 rounded transition-all flex items-center justify-center ${isActive('heading', { level: 2 }) ? 'bg-forest text-white shadow' : 'hover:bg-white hover:text-orange text-forest/60'}`} 
                  title="Heading 2"
              >
                  <i className="ph-bold ph-text-h"></i>
              </button>

              <button 
                  onClick={(e) => { e.preventDefault(); editor?.chain().focus().toggleBulletList().run(); }} 
                  className={`w-8 h-8 rounded transition-all flex items-center justify-center ${isActive('bulletList') ? 'bg-forest text-white shadow' : 'hover:bg-white hover:text-orange text-forest/60'}`} 
                  title="Bullet List"
              >
                  <i className="ph-bold ph-list-bullets"></i>
              </button>

              <button 
                  onClick={(e) => { e.preventDefault(); editor?.chain().focus().toggleOrderedList().run(); }} 
                  className={`w-8 h-8 rounded transition-all flex items-center justify-center ${isActive('orderedList') ? 'bg-forest text-white shadow' : 'hover:bg-white hover:text-orange text-forest/60'}`} 
                  title="Numbered List"
              >
                  <i className="ph-bold ph-list-numbers"></i>
              </button>

              <div className="w-px h-6 bg-gray-300 mx-1"></div>

               <button 
                  onClick={(e) => { e.preventDefault(); editor?.chain().focus().undo().run(); }} 
                  disabled={!isReady || !editor?.can().undo()}
                  className="w-8 h-8 rounded hover:bg-white hover:shadow text-forest/60 hover:text-orange transition-all flex items-center justify-center disabled:opacity-30" 
                  title="Undo"
              >
                  <i className="ph-bold ph-arrow-u-up-left"></i>
              </button>
               <button 
                  onClick={(e) => { e.preventDefault(); editor?.chain().focus().redo().run(); }} 
                  disabled={!isReady || !editor?.can().redo()}
                  className="w-8 h-8 rounded hover:bg-white hover:shadow text-forest/60 hover:text-orange transition-all flex items-center justify-center disabled:opacity-30" 
                  title="Redo"
              >
                  <i className="ph-bold ph-arrow-u-up-right"></i>
              </button>

              <div className="w-px h-6 bg-gray-300 mx-1"></div>

              <button onClick={onRewrite} className="w-8 h-8 rounded hover:bg-orange/10 text-orange hover:text-orange transition-all flex items-center justify-center" title="Magic Rewrite Selection">
                   <i className="ph-bold ph-magic-wand"></i>
              </button>
          </div>
          <div className="flex items-center gap-3 shrink-0">
              <div className="hidden md:flex text-[10px] uppercase font-bold text-gray-400 items-center gap-1 whitespace-nowrap" title="Words in this section">
                  {liveWordCount.toLocaleString()} words
              </div>
              <div className="h-4 w-px bg-gray-200 hidden md:block"></div>
              <div className={`hidden md:flex text-[10px] uppercase font-bold text-gray-400 items-center gap-1 ${saveState === 'saving' ? 'animate-pulse' : ''}`}>
                  <i className={`ph-fill ph-floppy-disk ${saveState === 'saving' ? 'text-orange' : 'text-success'}`}></i> {saveState === 'saving' ? 'Saving...' : 'Saved'}
              </div>
              <div className="h-4 w-px bg-gray-200 hidden md:block"></div>
              
              <div className="flex items-center bg-white border border-gray-200 rounded px-2 py-1" title="AI Word Count per Click">
                  <i className="ph-bold ph-robot text-orange text-xs mr-2"></i>
                  <input 
                      type="number" 
                      value={wordCount} 
                      onChange={(e) => setWordCount(Number(e.target.value))} 
                      className="w-12 text-xs font-bold text-forest outline-none text-right" 
                      min="100" max={maxWordsLimit} step="100"
                  />
                  <span className="text-[10px] text-gray-400 ml-1">/ {maxWordsLimit} w</span>
              </div>
              
              <button onClick={toggleChat} className={`w-8 h-8 rounded transition-all flex items-center justify-center ${isChatOpen ? 'bg-forest text-white shadow' : 'hover:bg-white hover:text-orange text-forest/60'}`} title="Toggle AI Chat">
                  <i className={`ph-bold ${'ph-chats'}`}></i>
              </button>
              
              <button onClick={onCopyChapter} className="text-xs font-bold uppercase text-orange hover:bg-orange/10 px-3 py-1.5 rounded transition-all flex items-center">
                  <i className="ph-bold ph-copy mr-2"></i> Copy
              </button>
              
              <button onClick={toggleZenMode} className={`w-8 h-8 rounded hover:bg-gray-100 text-gray-500 hover:text-forest transition-all flex items-center justify-center ${isZenMode ? 'bg-orange/10 text-orange' : ''}`} title="Zen Mode">
                  <i className={`ph-bold ${isZenMode ? 'ph-arrows-in' : 'ph-arrows-out'}`}></i>
              </button>
          </div>
      </div>
  );
};

export default EditorToolbar;