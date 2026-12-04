
import React, { useState } from 'react';
import { useToast } from '../contexts';
import { FrontMatterItem, BackMatterItem, Chapter } from '../types';

interface StructureViewProps {
  frontMatter: FrontMatterItem[];
  setFrontMatter: (items: FrontMatterItem[]) => void;
  backMatter: BackMatterItem[];
  setBackMatter: (items: BackMatterItem[]) => void;
  chapters: Chapter[];
  setActiveTab: (tab: string) => void;
}

const StructureView: React.FC<StructureViewProps> = ({ frontMatter, setFrontMatter, backMatter, setBackMatter, chapters, setActiveTab }) => {
  const [editingItem, setEditingItem] = useState<any>(null); 
  const [tempContent, setTempContent] = useState("");
  const [newFrontName, setNewFrontName] = useState("");
  const [newBackName, setNewBackName] = useState("");
  const { addToast } = useToast();

  const toggle = (list: any[], setList: (l: any[]) => void, id: string) => { 
      const newList = list.map(item => item.id === id ? {...item, enabled: !item.enabled} : item); 
      setList(newList); 
  };

  const moveItem = (list: any[], setList: (l: any[]) => void, index: number, direction: number) => {
      if ((direction === -1 && index === 0) || (direction === 1 && index === list.length - 1)) return;
      const newList = [...list];
      const temp = newList[index];
      newList[index] = newList[index + direction];
      newList[index + direction] = temp;
      setList(newList);
  };

  const addItem = (list: any[], setList: (l: any[]) => void, name: string, setName: (n: string) => void) => {
      if (!name.trim()) return;
      const newItem = { id: `custom_${Date.now()}`, label: name, enabled: true, content: "" };
      setList([...list, newItem]);
      setName("");
      addToast(`Added "${name}"`, "success");
  };

  const deleteItem = (list: any[], setList: (l: any[]) => void, id: string) => {
      if(confirm("Delete this section?")) {
          setList(list.filter(item => item.id !== id));
          addToast("Section deleted", "info");
      }
  };

  const openEdit = (type: 'front' | 'back', item: any) => {
      setEditingItem({ type, ...item });
      setTempContent(item.content || "");
  };

  const saveEdit = () => {
      const { type, id } = editingItem;
      const list = type === 'front' ? frontMatter : backMatter;
      const setList = type === 'front' ? setFrontMatter : setBackMatter;
      const newList = list.map(item => item.id === id ? { ...item, content: tempContent } : item);
      setList(newList);
      setEditingItem(null);
      addToast("Content Saved!", "success");
  };

  // Helper to calculate word count from HTML content
  const getWordCount = (html: string) => {
      if (!html) return 0;
      const text = html.replace(/<[^>]*>?/gm, '');
      return text.split(/\s+/).filter(w => w.length > 0).length;
  };

  const totalWords = chapters.reduce((acc, c) => acc + getWordCount(c.content), 0);

  return (
      <div className="flex-1 p-8 animate-fade-in overflow-y-auto relative pb-32">
          {/* QUICK EDIT MODAL */}
          {editingItem && (
              <div className="fixed inset-0 z-[100] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                  <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl flex flex-col max-h-[80vh]">
                      <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                          <h3 className="font-serif text-2xl text-forest">Edit: {editingItem.label}</h3>
                          <button onClick={() => setEditingItem(null)} className="text-gray-400 hover:text-red-500"><i className="ph-bold ph-x text-xl"></i></button>
                      </div>
                      <div className="flex-1 p-6 overflow-y-auto">
                          <div 
                              className="w-full h-64 p-4 border border-gray-200 rounded-xl outline-none focus:border-orange overflow-auto" 
                              contentEditable={true}
                              onInput={(e) => setTempContent(e.currentTarget.innerHTML)}
                              dangerouslySetInnerHTML={{__html: tempContent}}
                          ></div>
                      </div>
                      <div className="p-6 border-t border-gray-100 flex justify-end gap-3">
                          <button onClick={() => setEditingItem(null)} className="px-6 py-2 rounded-xl text-gray-500 hover:bg-gray-100 font-bold uppercase text-xs">Cancel</button>
                          <button onClick={saveEdit} className="px-6 py-2 bg-orange text-white rounded-xl font-bold uppercase text-xs hover:bg-orange-hover shadow-lg">Save Changes</button>
                      </div>
                  </div>
              </div>
          )}

          <div className="max-w-4xl mx-auto">
              <div className="flex justify-between items-end mb-8">
                <h2 className="font-serif text-4xl text-forest text-center">Book Structure</h2>
                <div className="bg-forest/10 px-4 py-2 rounded-lg text-forest font-bold text-xs uppercase tracking-wide">
                    Total Words: {totalWords.toLocaleString()}
                </div>
              </div>

              <div className="grid gap-8">
                  {/* Front Matter */}
                  <div className="bg-white p-6 rounded-3xl shadow-paper">
                      <h3 className="text-orange font-bold uppercase text-sm mb-4">Front Matter</h3>
                      <div className="space-y-2 mb-4">
                          {frontMatter.map((item, index) => (
                              <div key={item.id} className={`p-3 rounded-xl border flex items-center gap-3 transition-all ${item.enabled ? 'border-orange bg-orange/5' : 'border-gray-100'}`}>
                                  <div className="flex flex-col gap-1">
                                      <button onClick={() => moveItem(frontMatter, setFrontMatter, index, -1)} disabled={index===0} className="text-gray-300 hover:text-orange disabled:opacity-0"><i className="ph-bold ph-caret-up"></i></button>
                                      <button onClick={() => moveItem(frontMatter, setFrontMatter, index, 1)} disabled={index===frontMatter.length-1} className="text-gray-300 hover:text-orange disabled:opacity-0"><i className="ph-bold ph-caret-down"></i></button>
                                  </div>
                                  <div className="flex-1 cursor-pointer" onClick={() => toggle(frontMatter, setFrontMatter, item.id)}>
                                      <span className="font-medium text-forest">{item.label}</span>
                                  </div>
                                  <div className="flex gap-2">
                                      <button onClick={() => openEdit('front', item)} className="w-8 h-8 rounded-full bg-white border border-gray-200 text-gray-400 hover:text-forest hover:border-forest flex items-center justify-center shadow-sm" title="Quick Edit Content"><i className="ph-bold ph-pencil-simple text-xs"></i></button>
                                      <button onClick={() => deleteItem(frontMatter, setFrontMatter, item.id)} className="w-8 h-8 rounded-full bg-white border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-500 flex items-center justify-center shadow-sm" title="Delete"><i className="ph-bold ph-trash text-xs"></i></button>
                                      <div onClick={() => toggle(frontMatter, setFrontMatter, item.id)} className={`w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${item.enabled ? 'bg-orange border-orange text-white' : 'bg-white border-gray-200 text-transparent'}`}><i className="ph-bold ph-check text-xs"></i></div>
                                  </div>
                              </div>
                          ))}
                      </div>
                      <div className="flex gap-2">
                          <input value={newFrontName} onChange={e => setNewFrontName(e.target.value)} placeholder="New Section Name..." className="flex-1 px-4 py-2 bg-gray-50 rounded-xl border border-transparent focus:border-orange outline-none text-sm" onKeyDown={e => e.key === 'Enter' && addItem(frontMatter, setFrontMatter, newFrontName, setNewFrontName)} />
                          <button onClick={() => addItem(frontMatter, setFrontMatter, newFrontName, setNewFrontName)} className="px-4 py-2 bg-forest text-white rounded-xl text-xs font-bold uppercase hover:bg-orange transition-all">Add</button>
                      </div>
                  </div>

                  {/* Body */}
                  <div className="bg-white p-6 rounded-3xl shadow-paper">
                      <h3 className="text-forest font-bold uppercase text-sm mb-4">Body (Chapters)</h3>
                      {chapters.length === 0 ? (
                           <div onClick={() => setActiveTab('outline')} className="p-8 rounded-xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center cursor-pointer hover:border-orange hover:bg-orange/5 gap-2 text-center">
                                <i className="ph-bold ph-list-plus text-2xl text-gray-300"></i>
                                <span className="font-bold text-gray-400">No chapters yet. Go to Outline to generate.</span>
                           </div>
                      ) : (
                          <div className="space-y-2">
                             {chapters.map((c, i) => (
                                 <div key={c.id} className="p-4 rounded-xl border border-gray-100 flex items-center justify-between bg-white">
                                      <div className="flex items-center gap-3 overflow-hidden">
                                         <span className="w-6 h-6 rounded-full bg-forest/5 flex items-center justify-center text-xs font-bold text-forest shrink-0">{i+1}</span>
                                         <span className="font-serif font-medium text-forest truncate">{c.title || "Untitled Chapter"}</span>
                                      </div>
                                      <div className="flex items-center gap-4 shrink-0">
                                           <span className="text-[10px] font-bold uppercase text-gray-400 bg-gray-50 px-2 py-1 rounded">
                                               {getWordCount(c.content)} words
                                           </span>
                                           <button onClick={() => setActiveTab('outline')} className="text-orange hover:underline text-xs font-bold">Manage</button>
                                      </div>
                                 </div>
                             ))}
                             <button onClick={() => setActiveTab('outline')} className="w-full py-3 mt-2 rounded-xl border border-forest bg-forest/5 text-forest font-bold text-xs uppercase hover:bg-forest hover:text-white transition-all flex items-center justify-center gap-2">
                                Manage & Reorder Chapters <i className="ph-bold ph-arrow-right"></i>
                             </button>
                          </div>
                      )}
                  </div>

                  {/* Back Matter */}
                  <div className="bg-white p-6 rounded-3xl shadow-paper">
                      <h3 className="text-orange font-bold uppercase text-sm mb-4">Back Matter</h3>
                      <div className="space-y-2 mb-4">
                          {backMatter.map((item, index) => (
                              <div key={item.id} className={`p-3 rounded-xl border flex items-center gap-3 transition-all ${item.enabled ? 'border-orange bg-orange/5' : 'border-gray-100'}`}>
                                  <div className="flex flex-col gap-1">
                                      <button onClick={() => moveItem(backMatter, setBackMatter, index, -1)} disabled={index===0} className="text-gray-300 hover:text-orange disabled:opacity-0"><i className="ph-bold ph-caret-up"></i></button>
                                      <button onClick={() => moveItem(backMatter, setBackMatter, index, 1)} disabled={index===backMatter.length-1} className="text-gray-300 hover:text-orange disabled:opacity-0"><i className="ph-bold ph-caret-down"></i></button>
                                  </div>
                                  <div className="flex-1 cursor-pointer" onClick={() => toggle(backMatter, setBackMatter, item.id)}>
                                      <span className="font-medium text-forest">{item.label}</span>
                                  </div>
                                  <div className="flex gap-2">
                                      <button onClick={() => openEdit('back', item)} className="w-8 h-8 rounded-full bg-white border border-gray-200 text-gray-400 hover:text-forest hover:border-forest flex items-center justify-center shadow-sm" title="Quick Edit Content"><i className="ph-bold ph-pencil-simple text-xs"></i></button>
                                      <button onClick={() => deleteItem(backMatter, setBackMatter, item.id)} className="w-8 h-8 rounded-full bg-white border border-gray-200 text-gray-400 hover:text-red-500 hover:border-red-500 flex items-center justify-center shadow-sm" title="Delete"><i className="ph-bold ph-trash text-xs"></i></button>
                                      <div onClick={() => toggle(backMatter, setBackMatter, item.id)} className={`w-8 h-8 rounded-full border flex items-center justify-center cursor-pointer transition-colors ${item.enabled ? 'bg-orange border-orange text-white' : 'bg-white border-gray-200 text-transparent'}`}><i className="ph-bold ph-check text-xs"></i></div>
                                  </div>
                              </div>
                          ))}
                      </div>
                      <div className="flex gap-2">
                          <input value={newBackName} onChange={e => setNewBackName(e.target.value)} placeholder="New Section Name..." className="flex-1 px-4 py-2 bg-gray-50 rounded-xl border border-transparent focus:border-orange outline-none text-sm" onKeyDown={e => e.key === 'Enter' && addItem(backMatter, setBackMatter, newBackName, setNewBackName)} />
                          <button onClick={() => addItem(backMatter, setBackMatter, newBackName, setNewBackName)} className="px-4 py-2 bg-forest text-white rounded-xl text-xs font-bold uppercase hover:bg-orange transition-all">Add</button>
                      </div>
                  </div>
              </div>
          </div>
      </div>
  );
};

export default StructureView;
