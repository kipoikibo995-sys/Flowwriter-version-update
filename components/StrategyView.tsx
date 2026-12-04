
import React, { useRef } from 'react';
import { useToast, useJob, useAlert } from '../contexts';
import { generateAIContent, describeAIError } from '../services/aiService';
import { Type } from '@google/genai';
import LoadingOverlay from './LoadingOverlay';
import { HOT_NICHES } from '../constants';
import { Strategy, StrategyData } from '../types';

interface StrategyViewProps {
  strategy: Strategy;
  setStrategy: (s: Strategy) => void;
  strategyData: StrategyData | null;
  setStrategyData: (sd: StrategyData | null) => void;
  setActiveTab: (tab: string) => void;
  model: string;
}

const JOB_ID = 'strategy_gen';

const strategySchema = {
    type: Type.OBJECT,
    properties: {
        niche_score: { type: Type.NUMBER, description: "Score from 1-10 for the niche potential." },
        score_reasoning: { type: Type.STRING, description: "Brief explanation for the score." },
        market_analysis: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of market analysis points." },
        reader_persona: {
            type: Type.OBJECT,
            properties: {
                pain: { type: Type.STRING, description: "The primary pain point of the reader." },
                desire: { type: Type.STRING, description: "The primary desire of the reader." }
            },
            required: ["pain", "desire"]
        },
        titles: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of 5-7 suggested book titles." },
        keywords: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of 7 relevant KDP keywords." },
        categories: { type: Type.ARRAY, items: { type: Type.STRING }, description: "List of 2-3 KDP categories." },
        description: { type: Type.STRING, description: "A compelling book description using simple HTML tags like <b>, <h2>, <ul>, <li>." }
    },
    required: ["niche_score", "score_reasoning", "market_analysis", "reader_persona", "titles", "keywords", "categories", "description"]
};

const StrategyView: React.FC<StrategyViewProps> = ({ strategy, setStrategy, strategyData, setStrategyData, setActiveTab, model }) => {
  const { addToast } = useToast();
  const { activeJobs, startJob, updateJob, endJob } = useJob();
  const { showAlert } = useAlert();
  const currentJob = activeJobs[JOB_ID];
  
  const progressInterval = useRef<any>(null);

  const handleAnalyze = async () => { 
      if (!strategy.topic) {
          addToast("Please enter a topic first.", "error");
          return;
      }
      
      startJob(JOB_ID, "Analyzing Market Data...");
      
      let progress = 0;
      progressInterval.current = setInterval(() => {
          progress += Math.floor(Math.random() * 5) + 1;
          if (progress > 90) progress = 90;
          updateJob(JOB_ID, progress);
      }, 500);

      await new Promise(resolve => setTimeout(resolve, 100));
      
      try { 
          const prompt = `Act as a KDP Publishing Expert. Analyze the following book idea. Topic: "${strategy.topic}", Target Audience: "${strategy.audience}". Provide a full market analysis based on the required JSON schema.`;
          
          const res = await generateAIContent(prompt, model, strategySchema); 
          
          let json;
          try {
              json = JSON.parse(res);
          } catch(e) {
              console.error("JSON Parse Error:", e);
              // Fallback if parsing fails despite schema
              json = { niche_score: 5, score_reasoning: "AI response format error. The response was not valid JSON.", market_analysis: [], reader_persona: {}, titles: [], keywords: [], categories: [], description: res };
          }
          
          setStrategyData(json); 
          addToast("Strategy Created", "success"); 
      } catch (e: any) { 
          console.error("AI Generation Error:", e);
          
          if (e.message === "QUOTA_EXCEEDED") {
              showAlert(
                  "Quota Limit Reached", 
                  "You have exceeded the free tier usage limits.\n\nOption 1: Wait. Free quotas often reset every minute or daily.\nOption 2: Upgrade. You can enable billing on your Google Cloud project to increase limits (please review Google's API pricing and policies beforehand).", 
                  "error"
              );
          } else if (e.message === "INVALID_API_KEY" || e.message === "API_KEY_MISSING") {
              showAlert("Configuration Error", "Your Gemini API key is missing or incorrect. Add it in Settings.", "error", [{ label: "Settings", onClick: () => setActiveTab('settings'), primary: true }]);
          } else if (e.message === "NETWORK_ERROR") {
              showAlert("Connection Failed", "Could not connect to Google AI. Please check your internet connection.", "error");
          } else {
              addToast("AI Error: " + describeAIError(e), "error");
          }
      } finally { 
          clearInterval(progressInterval.current);
          updateJob(JOB_ID, 100, "Finalizing...");
          setTimeout(() => {
              endJob(JOB_ID);
          }, 500);
      } 
  };

  const handleTemplateSelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
      const idx = e.target.value;
      if(!idx) return;
      const t = HOT_NICHES[Number(idx)];
      setStrategy({...strategy, topic: t.topic, audience: t.audience});
  };

  return (
      <div className="flex-1 flex flex-col animate-fade-in p-6 overflow-y-auto pb-32">
          {currentJob && currentJob.isRunning && (
              <LoadingOverlay 
                  message={currentJob.message} 
                  progress={currentJob.progress} 
                  variant="standard" 
              />
          )}
          
          {!strategyData ? (
              <div className="max-w-2xl mx-auto w-full mt-8">
                  <h2 className="font-serif text-4xl text-forest mb-2 text-center">Strategic Blueprint</h2>
                  <p className="text-center text-forest/60 font-sans text-sm tracking-widest uppercase mb-8">Define your path to bestseller</p>
                  
                  <div className="bg-white p-8 rounded-[40px] shadow-paper border border-forest/5 space-y-6">
                      <div className="bg-orange/5 p-4 rounded-2xl border border-orange/10">
                          <label className="text-xs font-bold text-orange uppercase flex items-center gap-2 mb-2"><i className="ph-bold ph-lightning"></i> Instant Inspiration</label>
                          <select id="tour-hot-niche" onChange={handleTemplateSelect} className="w-full p-3 bg-white rounded-xl border border-orange/20 text-sm text-forest font-medium outline-none focus:border-orange">
                              {HOT_NICHES.map((n, i) => <option key={i} value={i===0?'':i}>{n.label}</option>)}
                          </select>
                      </div>

                      <div id="tour-strategy-topic">
                          <label className="text-xs font-bold text-forest/40 uppercase tracking-widest">Core Topic</label>
                          <input value={strategy.topic} onChange={e => setStrategy({...strategy, topic: e.target.value})} className="w-full p-4 bg-gray-50 border-2 border-transparent focus:border-orange/20 focus:bg-white outline-none rounded-xl mt-1 font-serif text-xl text-forest placeholder-gray-300 transition-all" placeholder="e.g. The Art of Modern Stoicism" />
                      </div>
                      <div>
                          <label className="text-xs font-bold text-forest/40 uppercase tracking-widest">Target Audience</label>
                          <input value={strategy.audience} onChange={e => setStrategy({...strategy, audience: e.target.value})} className="w-full p-4 bg-gray-50 border-2 border-transparent focus:border-orange/20 focus:bg-white outline-none rounded-xl mt-1 font-sans text-sm text-forest placeholder-gray-300 transition-all" placeholder="e.g. Overwhelmed executives seeking clarity" />
                      </div>
                      <button id="tour-strategy-generate" onClick={handleAnalyze} disabled={!!currentJob} className="w-full py-4 bg-forest text-white rounded-xl font-bold uppercase tracking-widest hover:bg-orange transition-all shadow-lg hover:shadow-orange/20 disabled:opacity-50 mt-4">
                          {currentJob ? 'Analyzing Market...' : 'Generate Blueprint'}
                      </button>
                  </div>
              </div>
          ) : (
              <div className="max-w-5xl mx-auto w-full mb-10 space-y-6">
                  <div className="flex justify-between items-center border-b border-gray-100 pb-4">
                      <h2 className="font-serif text-3xl text-forest">Market Analysis</h2>
                      <button onClick={() => setStrategyData(null)} className="text-forest/60 hover:text-orange font-bold text-xs uppercase tracking-widest"><i className="ph-bold ph-arrow-left mr-1"></i> Refine Inputs</button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      {/* Left Column */}
                      <div className="md:col-span-1 space-y-6">
                          {/* Score Card */}
                          <div className="bg-forest text-cream p-6 rounded-3xl shadow-lg text-center relative overflow-hidden">
                              <div className="absolute top-0 right-0 w-32 h-32 bg-white opacity-5 rounded-full -mr-10 -mt-10"></div>
                              <h3 className="text-[10px] font-bold uppercase tracking-widest opacity-60 mb-2">Niche Viability</h3>
                              <div className="font-serif text-6xl mb-2">{strategyData.niche_score}<span className="text-2xl opacity-50">/10</span></div>
                              <p className="text-xs opacity-80 px-2 leading-relaxed">{strategyData.score_reasoning}</p>
                          </div>
                          
                          {/* Persona Card */}
                          <div className="bg-white p-6 rounded-3xl shadow-paper border border-gray-100">
                              <h4 className="font-serif text-lg text-forest mb-4 border-b pb-2">Reader Profile</h4>
                              <div className="space-y-4">
                                  <div className="bg-red-50 p-4 rounded-xl">
                                      <strong className="text-[10px] font-bold uppercase tracking-widest text-red-400 block mb-1">Pain Points</strong>
                                      <p className="text-sm text-gray-700">{strategyData.reader_persona?.pain || strategyData.reader_persona?.pain_points}</p>
                                  </div>
                                  <div className="bg-blue-50 p-4 rounded-xl">
                                      <strong className="text-[10px] font-bold uppercase tracking-widest text-blue-400 block mb-1">Desires</strong>
                                      <p className="text-sm text-gray-700">{strategyData.reader_persona?.desire || strategyData.reader_persona?.desires}</p>
                                  </div>
                              </div>
                          </div>
                      </div>

                      {/* Right Column */}
                      <div className="md:col-span-2 space-y-6">
                          {/* Titles */}
                          <div className="bg-white p-6 rounded-3xl shadow-paper border border-gray-100">
                              <h3 className="font-serif text-xl text-forest mb-4">Winning Titles</h3>
                              <div className="space-y-2">
                                  {(strategyData.titles || strategyData.suggested_titles)?.map((t,i) => (
                                      <div key={i} onClick={() => {setStrategy({...strategy, finalTitle: t}); addToast("Title Selected", "success")}} className={`p-4 rounded-xl border cursor-pointer transition-all flex items-center justify-between group ${strategy.finalTitle === t ? 'border-orange bg-orange/5' : 'border-gray-100 hover:border-orange/30 hover:bg-gray-50'}`}>
                                          <span className={`font-serif text-lg ${strategy.finalTitle === t ? 'text-forest font-bold' : 'text-gray-500 group-hover:text-forest'}`}>{t}</span>
                                          {strategy.finalTitle === t && <i className="ph-fill ph-check-circle text-orange text-xl"></i>}
                                      </div>
                                  ))}
                              </div>
                          </div>

                          {/* SEO Grid */}
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                              <div className="bg-white p-5 rounded-2xl shadow-paper border border-gray-100">
                                  <h4 className="font-bold text-xs uppercase tracking-widest text-gray-400 mb-3">KDP Keywords</h4>
                                  <div className="flex flex-wrap gap-2">
                                      {(strategyData.keywords || strategyData.kdp_keywords)?.map((kw, i) => (
                                          <span key={i} className="px-2 py-1 bg-gray-100 text-gray-600 rounded text-xs font-bold border border-gray-200">{kw}</span>
                                      ))}
                                  </div>
                              </div>
                              <div className="bg-white p-5 rounded-2xl shadow-paper border border-gray-100">
                                  <h4 className="font-bold text-xs uppercase tracking-widest text-gray-400 mb-3">Categories</h4>
                                  <ul className="space-y-2">
                                      {strategyData.categories?.map((cat, i) => (
                                          <li key={i} className="text-sm text-gray-600 flex items-center gap-2">
                                              <i className="ph-bold ph-folder text-orange/60"></i>
                                              {cat}
                                          </li>
                                      ))}
                                  </ul>
                              </div>
                          </div>

                          {/* Description */}
                          <div className="bg-white p-6 rounded-3xl shadow-paper border border-gray-100">
                              <div className="flex justify-between items-center mb-4">
                                  <h3 className="font-serif text-xl text-forest">Amazon Description</h3>
                                  <button onClick={() => {navigator.clipboard.writeText(strategyData.description || strategyData.book_description || ''); addToast("HTML Copied", "success")}} className="px-3 py-1 rounded-lg bg-orange text-white text-xs font-bold uppercase hover:bg-orange-hover transition-all">Copy HTML</button>
                              </div>
                              <div className="bg-gray-50 p-4 rounded-xl text-sm text-gray-600 overflow-auto max-h-60 leading-relaxed space-y-2 border border-gray-200" dangerouslySetInnerHTML={{__html: strategyData.description || strategyData.book_description || ''}}></div>
                          </div>
                          
                          <div className="flex justify-end pt-4 pb-8">
                              <button onClick={() => setActiveTab('structure')} className="px-8 py-4 bg-forest text-white rounded-2xl font-bold uppercase tracking-widest hover:bg-orange transition-all shadow-lg hover:shadow-orange/20 transform hover:-translate-y-1 flex items-center gap-2">
                                  Next: Structure <i className="ph-bold ph-arrow-right"></i>
                              </button>
                          </div>
                      </div>
                  </div>
              </div>
          )}
      </div>
  );
};

export default StrategyView;
