
import React, { useState, useEffect } from 'react';
import { useToast, useJob, useAlert } from '../contexts';
import { generateAIContent, describeAIError } from '../services/aiService';
import { cleanJsonResponse } from '../utils';
import { Type } from '@google/genai';
import LoadingOverlay from './LoadingOverlay';
import { Strategy, Chapter } from '../types';
import { PLAN_LIMITS } from '../constants';

interface OutlineViewProps {
  strategy: Strategy;
  chapters: Chapter[];
  setChapters: (chapters: Chapter[] | ((prev: Chapter[]) => Chapter[])) => void;
  setActiveTab: (tab: string) => void;
  setEditorActiveId: (id: string | number) => void;
  model: string;
  currentPlan: typeof PLAN_LIMITS.REGULAR;
}

const JOB_OUTLINE = 'outline_gen';

const outlineSchema = {
    type: Type.ARRAY,
    items: {
        type: Type.OBJECT,
        properties: {
            title: { type: Type.STRING, description: "The title of the chapter." },
            summary: { type: Type.STRING, description: "A detailed summary of the chapter's content and key points." }
        },
        required: ["title", "summary"]
    }
};

const regenSchema = {
    type: Type.OBJECT,
    properties: {
        title: { type: Type.STRING, description: "A new, improved title for the chapter." },
        summary: { type: Type.STRING, description: "A new, improved, and detailed summary for the chapter." }
    },
    required: ["title", "summary"]
};

const OutlineView: React.FC<OutlineViewProps> = ({ strategy, chapters, setChapters, setActiveTab, setEditorActiveId, model, currentPlan }) => {
  const { activeJobs, startJob, updateJob, endJob } = useJob();
  const outlineJob = activeJobs[JOB_OUTLINE];
  const { showAlert } = useAlert();

  const [regeneratingChapterId, setRegeneratingChapterId] = useState<number | string | null>(null);
  const [expandedIds, setExpandedIds] = useState<(number | string)[]>([]); 
  const { addToast } = useToast();
  
  // Plan Limits
  const maxChaptersLimit = currentPlan.maxChapters;
  
  // State for user selected chapter count (default to max allowed)
  const [targetChapterCount, setTargetChapterCount] = useState(Math.min(10, maxChaptersLimit));

  // Sync target count if plan changes (e.g. user upgrades while on this screen)
  useEffect(() => {
      if (targetChapterCount > maxChaptersLimit) {
          setTargetChapterCount(maxChaptersLimit);
      }
  }, [maxChaptersLimit, targetChapterCount]);

  const toggleExpand = (id: number | string) => setExpandedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  const expandAll = () => setExpandedIds(chapters.map(c => c.id));
  const collapseAll = () => setExpandedIds([]);

  const handleJumpToWrite = (id: number | string) => {
      setEditorActiveId(id);
      setActiveTab('write');
      addToast("Switched to Editor", "info");
  };

  const handleError = (e: any) => {
      if (e.message === "QUOTA_EXCEEDED") {
          showAlert(
              "Quota Limit Reached", 
              "You have exceeded the free tier usage limits.\n\nOption 1: Wait. Free quotas often reset every minute or daily.\nOption 2: Upgrade. You can enable billing on your Google Cloud project to increase limits (please review Google's API pricing and policies beforehand).", 
              "error"
          );
      } else if (e.message === "INVALID_API_KEY" || e.message === "API_KEY_MISSING") {
          showAlert("Configuration Error", "Your Gemini API key is missing or incorrect. Add it in Settings.", "error", [{ label: "Settings", onClick: () => setActiveTab('settings'), primary: true }]);
      } else {
          addToast("Error: " + describeAIError(e), "error"); 
      }
  };

  // --- OUTLINE GENERATION ---
  const handleGenerate = async () => { 
      if (!strategy.topic) return addToast("No topic defined in Strategy.", "error"); 
      const written = chapters.filter(c => c.content && c.content.replace(/<[^>]*>/g, '').trim().length > 0).length;
      if (written > 0 && !confirm(`Generating a new outline replaces all ${chapters.length} chapters, including ${written} with written content. Continue?`)) return;
      
      startJob(JOB_OUTLINE, `Structuring ${targetChapterCount} Chapters...`);

      let progress = 0;
      const progressInt = setInterval(() => {
         progress = Math.min(90, progress + 5);
         updateJob(JOB_OUTLINE, progress);
      }, 300);

      try { 
          const prompt = `Act as a Professional Book Editor and Author. For a book on the topic "${strategy.topic}", written for the audience "${strategy.audience || 'general readers'}", create a detailed outline for exactly ${targetChapterCount} chapters. The outline should be comprehensive and logical.`;
          const res = await generateAIContent(prompt, model, outlineSchema); 
          let json;
          try {
              json = JSON.parse(cleanJsonResponse(res));
          } catch(e) {
              json = null;
          }
          if (!Array.isArray(json) || json.length === 0) throw new Error("The AI returned an outline that could not be read. Please try again.");

          // Ensure strict limit based on USER SELECTION (not just plan limit)
          const limitedJson = json.slice(0, targetChapterCount);

          // Use crypto.randomUUID if available, else standard Date fallback, ensuring no collision in loop
          setChapters(limitedJson.map((c: any) => ({ 
              id: (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `chap_${Date.now()}_${Math.random().toString(36).substr(2,9)}`, 
              ...c, 
              content: "" 
          }))); 
          
          addToast(`Generated ${limitedJson.length} Chapters`, "success");

      } catch (e: any) { 
          handleError(e);
      } finally {
          clearInterval(progressInt);
          endJob(JOB_OUTLINE);
      }
  };

  // --- SINGLE CHAPTER REGEN ---
  const handleRegenerateChapter = async (id: number | string, index: number) => {
      setRegeneratingChapterId(id);
      try {
          const current = chapters[index];
          const others = chapters.map((c, i) => `${i + 1}. ${c.title}`).join('\n');
          const prompt = `Act as a Professional Book Editor. A book on the topic "${strategy.topic}" is for the audience "${strategy.audience}".
Full chapter list:
${others}

Rewrite the title and summary for Chapter ${index + 1}, keeping its place and purpose in the book.
Current title: "${current?.title || ''}"
Current summary: "${current?.summary || ''}"
Make it more compelling and detailed, and do not overlap with the other chapters.`;
          const res = await generateAIContent(prompt, model, regenSchema);
          
          let json;
          try {
              json = JSON.parse(res);
          } catch(e) {
              json = null;
          }
          if (!json?.title) throw new Error("The AI response could not be read. Please try again.");
          
          setChapters(prev => prev.map(c => c.id === id ? { ...c, title: json.title, summary: json.summary || c.summary } : c));
          addToast("Chapter Regenerated", "success");
      } catch (e: any) {
          handleError(e);
      } finally {
          setRegeneratingChapterId(null);
      }
  };

  const moveChapter = (index: number, direction: number) => { 
    if ((direction === -1 && index === 0) || (direction === 1 && index === chapters.length - 1)) return; 
    const newChapters = [...chapters]; 
    const temp = newChapters[index]; 
    newChapters[index] = newChapters[index + direction]; 
    newChapters[index + direction] = temp; 
    setChapters(newChapters); 
  };
  
  const handleAddChapter = () => {
      if (chapters.length >= maxChaptersLimit) {
          const nextTier = currentPlan.id === 'regular' ? 'Pro' : 'Premium';
          showAlert(
              "Chapter Limit Reached",
              `You are on the ${currentPlan.name}. \nYou have reached the limit of ${maxChaptersLimit} chapters.\n\nPlease upgrade to ${nextTier} for more capacity.`,
              "warning",
              [{ label: "Go to Settings", onClick: () => setActiveTab('settings'), primary: true }]
          );
          return;
      }
      const newId = (typeof crypto !== 'undefined' && crypto.randomUUID) ? crypto.randomUUID() : `chap_${Date.now()}`; 
      setChapters([...chapters, { id: newId, title: "", summary: "", content: "" }]); 
      toggleExpand(newId);
  };

  return (
      <div className="flex-1 p-8 animate-fade-in overflow-y-auto pb-32">
          {outlineJob && outlineJob.isRunning && <LoadingOverlay message={outlineJob.message} progress={outlineJob.progress} variant="standard" />}
          
          <div className="max-w-4xl mx-auto">
              <div className="flex justify-between items-end mb-8">
                  <div className="text-center md:text-left">
                      <h2 className="font-serif text-4xl text-forest">Chapter Outline</h2>
                      {currentPlan.id !== 'premium' && (
                          <p className="text-xs font-bold text-gray-400 mt-2 uppercase tracking-widest">
                              {chapters.length} / {maxChaptersLimit} Chapters Used
                          </p>
                      )}
                  </div>
                  <div className="flex gap-2">
                       <button onClick={expandAll} className="px-3 py-1 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-500 hover:text-orange hover:border-orange transition-all">Expand All</button>
                       <button onClick={collapseAll} className="px-3 py-1 bg-white border border-gray-200 rounded-lg text-xs font-bold text-gray-500 hover:text-orange hover:border-orange transition-all">Collapse All</button>
                  </div>
              </div>
              
              {chapters.length === 0 ? (
                  <div className="text-center bg-white p-12 rounded-3xl shadow-paper">
                      <div className="w-20 h-20 bg-orange/10 rounded-full flex items-center justify-center mx-auto mb-6">
                          <i className="ph-fill ph-magic-wand text-3xl text-orange"></i>
                      </div>
                      <p className="text-forest mb-6 font-serif text-lg">Let AI structure your book for you.</p>
                      
                      {/* CHAPTER SELECTION SLIDER */}
                      <div className="max-w-xs mx-auto mb-8 bg-gray-50 p-6 rounded-2xl border border-gray-100">
                          <label className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4 block flex justify-between">
                              <span>Target Chapters</span>
                              <span className="text-orange text-lg">{targetChapterCount}</span>
                          </label>
                          <input 
                              type="range" 
                              min="3" 
                              max={maxChaptersLimit} 
                              value={targetChapterCount} 
                              onChange={(e) => setTargetChapterCount(Number(e.target.value))}
                              className="w-full accent-orange cursor-pointer h-2 bg-gray-200 rounded-lg appearance-none"
                          />
                          <div className="flex justify-between text-[10px] text-gray-400 font-bold uppercase mt-2">
                              <span>3 Min</span>
                              <span>{maxChaptersLimit} Max ({currentPlan.name})</span>
                          </div>
                      </div>

                      <button onClick={handleGenerate} disabled={!!outlineJob} className="px-8 py-4 bg-forest text-white rounded-2xl font-bold uppercase tracking-widest hover:bg-orange transition-all shadow-lg hover:shadow-orange/20 transform hover:-translate-y-1">
                          {outlineJob ? 'Structuring...' : `Generate ${targetChapterCount} Chapters`}
                      </button>
                      <div className="mt-4">
                          <button onClick={handleAddChapter} disabled={!!outlineJob} className="text-xs font-bold uppercase tracking-widest text-gray-400 hover:text-orange transition-colors">
                              <i className="ph-bold ph-plus mr-1"></i> Or add a chapter manually
                          </button>
                      </div>
                  </div>
              ) : (
                  <div className="space-y-3">
                      
                      {chapters.map((c, i) => {
                          const isExpanded = expandedIds.includes(c.id);
                          return (
                              <div key={c.id} className={`bg-white rounded-2xl border transition-all duration-300 ${isExpanded ? 'border-orange shadow-lg ring-1 ring-orange/20' : 'border-gray-100 shadow-sm hover:border-orange/30'}`}>
                                  <div 
                                      onClick={() => toggleExpand(c.id)}
                                      className="p-4 flex items-center gap-4 cursor-pointer group select-none"
                                  >
                                      <div className={`w-8 h-8 rounded-full flex items-center justify-center font-serif font-bold shrink-0 transition-colors ${isExpanded ? 'bg-orange text-white' : 'bg-forest/5 text-forest group-hover:bg-orange/10'}`}>
                                          {i + 1}
                                      </div>
                                      <div className="flex-1 min-w-0">
                                          <div className={`font-serif text-lg truncate ${c.title ? 'text-forest' : 'text-gray-300 italic'}`}>
                                              {c.title || "Untitled Chapter"}
                                          </div>
                                          {!isExpanded && c.summary && (
                                              <div className="text-xs text-gray-400 truncate mt-1">{c.summary}</div>
                                          )}
                                      </div>
                                      
                                      <div className="flex items-center gap-2">
                                          <button onClick={(e) => { e.stopPropagation(); handleJumpToWrite(c.id); }} className="w-8 h-8 rounded-full bg-forest/5 text-forest hover:bg-forest hover:text-white flex items-center justify-center transition-all opacity-0 group-hover:opacity-100" title="Jump to Write"><i className="ph-bold ph-pen-nib text-xs"></i></button>
                                          <i className={`ph-bold ph-caret-down text-gray-300 transition-transform duration-300 ${isExpanded ? 'rotate-180 text-orange' : 'group-hover:text-orange/50'}`}></i>
                                      </div>
                                  </div>

                                  <div className={`grid transition-all duration-300 ease-in-out ${isExpanded ? 'grid-rows-[1fr] opacity-100 pb-6 px-6' : 'grid-rows-[0fr] opacity-0 pb-0 px-6'}`}>
                                      <div className="overflow-hidden">
                                          <div className="pt-4 border-t border-gray-50 flex gap-4 items-start">
                                              <div className="flex flex-col gap-2 mt-2 pt-1">
                                                  <button onClick={(e) => { e.stopPropagation(); moveChapter(i, -1); }} disabled={i === 0} className="w-8 h-8 rounded-lg bg-gray-50 hover:bg-forest hover:text-white disabled:opacity-20 flex items-center justify-center transition-colors" title="Move Up"><i className="ph-bold ph-arrow-up text-xs"></i></button>
                                                  <button onClick={(e) => { e.stopPropagation(); moveChapter(i, 1); }} disabled={i === chapters.length - 1} className="w-8 h-8 rounded-lg bg-gray-50 hover:bg-forest hover:text-white disabled:opacity-20 flex items-center justify-center transition-colors" title="Move Down"><i className="ph-bold ph-arrow-down text-xs"></i></button>
                                              </div>

                                              <div className="flex-1 space-y-4">
                                                  <div>
                                                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Title</label>
                                                      <input 
                                                          value={c.title} 
                                                          onChange={(e) => { const n = [...chapters]; n[i].title = e.target.value; setChapters(n); }} 
                                                          className="font-serif text-xl text-forest w-full bg-transparent border-b border-gray-200 focus:border-orange outline-none py-1 transition-colors" 
                                                          placeholder="Chapter Title" 
                                                          autoFocus={isExpanded && !c.title}
                                                      />
                                                  </div>
                                                  <div>
                                                      <label className="block text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">Summary & Key Beats</label>
                                                      <textarea 
                                                          value={c.summary} 
                                                          onChange={(e) => { const n = [...chapters]; n[i].summary = e.target.value; setChapters(n); }} 
                                                          className="w-full p-4 bg-gray-50 rounded-xl text-sm text-gray-600 leading-relaxed outline-none border border-transparent focus:bg-white focus:border-orange focus:shadow-sm transition-all resize-y" 
                                                          rows={4} 
                                                          placeholder="Describe what happens in this chapter..." 
                                                      />
                                                  </div>
                                              </div>

                                              <div className="flex flex-col gap-2 mt-2 pt-1">
                                                  <button 
                                                      onClick={(e) => { e.stopPropagation(); handleRegenerateChapter(c.id, i); }} 
                                                      disabled={regeneratingChapterId === c.id} 
                                                      className="w-10 h-10 rounded-xl bg-orange/10 text-orange hover:bg-orange hover:text-white flex items-center justify-center transition-all shadow-sm" 
                                                      title="Regenerate with AI"
                                                  >
                                                      {regeneratingChapterId === c.id ? <i className="ph-bold ph-spinner animate-spin"></i> : <i className="ph-bold ph-magic-wand"></i>}
                                                  </button>
                                                  <button 
                                                      onClick={(e) => { e.stopPropagation(); if(confirm('Delete chapter?')) setChapters(chapters.filter(ch => ch.id !== c.id)); }} 
                                                      className="w-10 h-10 rounded-xl bg-red-50 text-red-400 hover:bg-red-500 hover:text-white flex items-center justify-center transition-all shadow-sm" 
                                                      title="Delete"
                                                  >
                                                      <i className="ph-bold ph-trash"></i>
                                                  </button>
                                              </div>

                                          </div>
                                      </div>
                                  </div>

                              </div>
                          );
                      })}
                      
                      <div className="pt-6 flex flex-col gap-4">
                          <button onClick={handleAddChapter} className="w-full py-4 border-2 border-dashed border-gray-200 rounded-2xl text-gray-400 font-bold uppercase tracking-widest hover:border-orange hover:text-orange hover:bg-orange/5 transition-all">
                              <i className="ph-bold ph-plus mr-2"></i> Add New Chapter
                          </button>
                          <div className="flex justify-between items-center">
                              <button onClick={() => { if(confirm('Clear all chapters?')) setChapters([]); }} className="text-red-400 text-xs font-bold uppercase hover:text-red-600 px-4 py-2 rounded hover:bg-red-50 transition-all">Clear All</button>
                              <button onClick={() => setActiveTab('write')} className="px-8 py-4 bg-forest text-white rounded-2xl font-bold uppercase tracking-widest hover:bg-orange transition-all shadow-lg hover:shadow-xl transform hover:-translate-y-1 flex items-center gap-3">
                                  Start Writing <i className="ph-fill ph-pen-nib"></i>
                              </button>
                          </div>
                      </div>
                  </div>
              )}
          </div>
      </div>
  );
};

export default OutlineView;
