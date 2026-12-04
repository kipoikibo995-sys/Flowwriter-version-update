
import React, { useState, useRef, useEffect } from 'react';
import { useToast, useAlert } from '../contexts';
import { generateAIContent, describeAIError } from '../services/aiService';
import { PLAN_LIMITS, MODEL_SUGGESTIONS, DEFAULT_MODEL } from '../constants';
import { Metadata } from '../types';
import { useLocalStorage, clearAllLocalData } from '../utils';

interface SettingsViewProps {
  onBackup: () => void;
  onRestoreFile: (file: File) => void;
  metadata: Metadata;
  setMetadata: (m: Metadata) => void;
  model: string;
  setModel: (model: string) => void;
  currentPlan: typeof PLAN_LIMITS.REGULAR;
  onEnterLicense: (key: string) => void;
}

const SettingsView: React.FC<SettingsViewProps> = ({ onBackup, onRestoreFile, model, setModel, currentPlan, onEnterLicense, metadata, setMetadata }) => {
  const { addToast } = useToast();
  const { showAlert } = useAlert();
  const fileRef = useRef<HTMLInputElement>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<string | null>(null); 
  
  // Track Last Backup Time
  const [lastBackup, setLastBackup] = useLocalStorage<string>('wf_last_backup', '');
  
  // License Input
  const [licenseInput, setLicenseInput] = useState('');

  // API Key State
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showApiKey, setShowApiKey] = useState(false);

  // Load API Key on Mount
  useEffect(() => {
    const stored = localStorage.getItem('wf_google_api_key');
    if (stored) {
        try {
            // Handle if it was stored as JSON string
            const parsed = JSON.parse(stored);
            setApiKeyInput(typeof parsed === 'string' ? parsed : stored);
        } catch {
            setApiKeyInput(stored);
        }
    }
  }, []);

  const saveApiKey = () => {
      // Save as simple JSON string to match useLocalStorage pattern if needed, or just raw
      // For compatibility with aiService parser, JSON stringify is safest if consistent
      localStorage.setItem('wf_google_api_key', JSON.stringify(apiKeyInput.trim()));
      addToast("API Key Saved Locally", "success");
      setTestStatus(null);
  };

  const handleBackupWrapper = () => {
      onBackup();
      const now = new Date();
      const timeString = now.toLocaleDateString() + ' ' + now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setLastBackup(timeString);
  };

  const handleRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = ''; // allow picking the same file again
      if (!file) return;
      if (!confirm('Restoring replaces the project that is currently open. Continue?')) return;
      onRestoreFile(file);
  };

  // Book details are edited locally and committed on blur / Enter.
  const [titleInput, setTitleInput] = useState(metadata.title || '');
  const [authorInput, setAuthorInput] = useState(metadata.author || '');
  useEffect(() => { setTitleInput(metadata.title || ''); setAuthorInput(metadata.author || ''); }, [metadata.title, metadata.author]);
  const commitDetails = () => {
      const title = titleInput.trim(); const author = authorInput.trim();
      if (title === (metadata.title || '') && author === (metadata.author || '')) return;
      setMetadata({ ...metadata, title, author });
      addToast("Book details saved", "success");
  };

  const [modelInput, setModelInput] = useState(model);
  const commitModel = () => {
      const m = modelInput.trim() || DEFAULT_MODEL;
      setModelInput(m);
      if (m !== model) { setModel(m); setTestStatus(null); addToast(`AI model set to ${m}`, "success"); }
  };

  const handleActivate = () => {
      const key = licenseInput.trim();
      if (key === PLAN_LIMITS.KEYS.PREMIUM) {
          onEnterLicense(key);
          addToast("Premium Unlimited Activated!", "success");
      } else if (key === PLAN_LIMITS.KEYS.PRO) {
          onEnterLicense(key);
          addToast("Pro Edition Activated!", "success");
      } else {
          addToast("Invalid License Key", "error");
      }
  };

  const testConnection = async () => {
      setIsTesting(true);
      setTestStatus(null);
      try {
          // Prioritize key in input for immediate feedback
          await generateAIContent("Hello", modelInput.trim() || DEFAULT_MODEL, undefined, apiKeyInput.trim());
          setTestStatus('success');
          addToast("Connection Successful! AI Ready.", "success");
          
          // Auto-save if success? Maybe optional, but let's stick to explicit save for now to match UI buttons
      } catch (e: any) {
          setTestStatus('error');
          if (e.message === "QUOTA_EXCEEDED") {
              showAlert(
                  "Quota Limit Reached", 
                  "You have exceeded the free tier usage limits.\n\nOption 1: Wait. Free quotas often reset every minute or daily.\nOption 2: Upgrade. You can enable billing on your Google Cloud project to increase limits (please review Google's API pricing and policies beforehand).", 
                  "warning"
              );
              // Consider valid for key check purposes if it's just quota
              setTestStatus('success'); 
          } else if (e.message === "INVALID_API_KEY" || e.message === "API_KEY_MISSING") {
              showAlert("Configuration Error", "The API Key is missing or incorrect. Please check your settings.", "error");
          } else {
              showAlert("Connection Failed", describeAIError(e), "error");
          }
      } finally {
          setIsTesting(false);
      }
  };

  const isPremium = currentPlan.id === 'premium';
  const isPro = currentPlan.id === 'pro';

  return (
      <div className="flex-1 p-6 animate-fade-in overflow-y-auto pb-32">
          {/* FIX: Wrapper div with min-h-full handles vertical centering without clipping overflow */}
          <div className="min-h-full flex items-center justify-center">
              <div className="w-full max-w-2xl bg-white p-10 rounded-[40px] shadow-paper border border-forest/5">
                  <h2 className="font-serif text-4xl text-forest mb-2">Settings & Configuration</h2>
                  <p className="text-forest/60 mb-8">Connect your engine and manage data.</p>
                  
                  <div className="space-y-8">

                      {/* BOOK DETAILS */}
                      <div className="bg-gray-50 p-6 rounded-3xl border border-gray-100">
                          <label className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-forest mb-4">
                              <i className="ph-bold ph-book-open text-orange"></i> Book Details
                          </label>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              <div>
                                  <label htmlFor="wf-book-title" className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Book Title</label>
                                  <input id="wf-book-title" value={titleInput} onChange={e => setTitleInput(e.target.value)} onBlur={commitDetails} onKeyDown={e => e.key === 'Enter' && commitDetails()} placeholder="Your book title" className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:border-orange outline-none text-sm text-forest transition-all" />
                              </div>
                              <div>
                                  <label htmlFor="wf-book-author" className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Author Name</label>
                                  <input id="wf-book-author" value={authorInput} onChange={e => setAuthorInput(e.target.value)} onBlur={commitDetails} onKeyDown={e => e.key === 'Enter' && commitDetails()} placeholder="Name printed on the book" className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl focus:border-orange outline-none text-sm text-forest transition-all" />
                              </div>
                          </div>
                          <p className="text-[10px] text-gray-500 mt-2">Used on the title page, copyright page, page headers and in AI prompts.</p>
                      </div>

                      {/* LICENSE SECTION */}
                      <div className={`p-6 rounded-3xl border ${isPremium ? 'bg-purple-50 border-purple-200' : isPro ? 'bg-amber-50 border-amber-200' : 'bg-gray-50 border-gray-100'}`}>
                          <div className="flex justify-between items-center mb-4">
                              <label className={`flex items-center gap-2 text-sm font-bold uppercase tracking-widest ${isPremium ? 'text-purple-700' : isPro ? 'text-amber-700' : 'text-forest'}`}>
                                  <i className={`ph-bold ${isPremium ? 'ph-crown' : isPro ? 'ph-star' : 'ph-lock-key'} ${isPremium ? 'text-purple-500' : isPro ? 'text-amber-500' : 'text-gray-400'}`}></i> 
                                  Current Plan: {currentPlan.name}
                              </label>
                          </div>
                          
                          {!isPremium ? (
                              <div className="space-y-3">
                                   <div className="flex gap-2">
                                      <input 
                                          type="text" 
                                          value={licenseInput}
                                          onChange={(e) => setLicenseInput(e.target.value)}
                                          placeholder="Enter License Key (Pro or Premium)..."
                                          className="flex-1 px-4 py-3 bg-white border border-gray-200 rounded-xl focus:border-orange outline-none text-sm text-forest font-mono transition-all"
                                      />
                                      <button onClick={handleActivate} className="px-6 py-3 bg-forest text-white rounded-xl font-bold uppercase text-xs hover:bg-orange transition-all shadow-lg">
                                          Activate
                                      </button>
                                   </div>
                                   <p className="text-[10px] text-gray-500">
                                       <strong>Regular:</strong> {PLAN_LIMITS.REGULAR.maxChapters} Chapters / {PLAN_LIMITS.REGULAR.maxWordsPerClick} words per click.<br/>
                                       <strong>Pro:</strong> {PLAN_LIMITS.PRO.maxChapters} Chapters / {PLAN_LIMITS.PRO.maxWordsPerClick} words per click.<br/>
                                       <strong>Premium:</strong> {PLAN_LIMITS.PREMIUM.maxChapters} Chapters / {PLAN_LIMITS.PREMIUM.maxWordsPerClick} words per click.
                                   </p>
                              </div>
                          ) : (
                              <div className="text-sm text-purple-800 font-medium">
                                  You have unlocked Premium capabilities!
                                  <div className="flex gap-4 mt-2">
                                      <div className="bg-white/50 px-3 py-1 rounded-lg text-xs border border-purple-200 text-purple-700">
                                          <span className="font-bold block text-lg">{PLAN_LIMITS.PREMIUM.maxChapters}</span>
                                          Chapters
                                      </div>
                                      <div className="bg-white/50 px-3 py-1 rounded-lg text-xs border border-purple-200 text-purple-700">
                                          <span className="font-bold block text-lg">{PLAN_LIMITS.PREMIUM.maxWordsPerClick}</span>
                                          AI Words
                                      </div>
                                  </div>
                              </div>
                          )}
                      </div>

                      {/* AI SETUP SECTION */}
                      <div className="bg-gray-50 p-6 rounded-3xl border border-gray-100">
                          
                          <div className="flex justify-between items-center mb-4">
                              <label className="flex items-center gap-2 text-sm font-bold uppercase tracking-widest text-forest">
                                  <i className="ph-bold ph-lightning text-orange"></i> AI Setup
                              </label>
                          </div>

                          <div className="space-y-4">
                              {/* API Key Input */}
                              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                                  <label className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">Google Gemini API Key</label>
                                  <div className="flex gap-2 mb-2">
                                      <div className="relative flex-1">
                                          <input 
                                              type={showApiKey ? "text" : "password"} 
                                              value={apiKeyInput}
                                              onChange={(e) => setApiKeyInput(e.target.value)}
                                              placeholder="Enter your Gemini API Key (AIza...)"
                                              className="w-full pl-4 pr-10 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-orange outline-none text-sm font-mono text-forest transition-all"
                                          />
                                          <button 
                                              onClick={() => setShowApiKey(!showApiKey)}
                                              className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-forest"
                                          >
                                              <i className={`ph-bold ${showApiKey ? 'ph-eye-slash' : 'ph-eye'}`}></i>
                                          </button>
                                      </div>
                                      <button 
                                          onClick={saveApiKey}
                                          className="px-6 py-3 bg-forest text-white rounded-xl font-bold uppercase text-xs hover:bg-orange transition-all shadow-sm whitespace-nowrap"
                                      >
                                          Save
                                      </button>
                                  </div>
                                  
                                  <div className="flex flex-col md:flex-row md:justify-between md:items-center gap-2 text-[10px] text-gray-500">
                                      <div className="flex items-center gap-1">
                                          <i className="ph-bold ph-lock-key text-gray-400"></i>
                                          Your key is stored locally in your browser and used only for communicating with Google services.
                                      </div>
                                      <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="flex items-center gap-1 text-orange hover:underline font-bold">
                                          How to get your Key <i className="ph-bold ph-arrow-square-out"></i>
                                      </a>
                                  </div>
                              </div>

                              {/* Model */}
                              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                                  <label htmlFor="wf-model" className="block text-xs font-bold text-gray-400 uppercase tracking-widest mb-2">AI Model</label>
                                  <input id="wf-model" list="wf-model-list" value={modelInput} onChange={e => setModelInput(e.target.value)} onBlur={commitModel} onKeyDown={e => e.key === 'Enter' && commitModel()} placeholder={DEFAULT_MODEL} className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:border-orange outline-none text-sm font-mono text-forest transition-all" />
                                  <datalist id="wf-model-list">{MODEL_SUGGESTIONS.map(m => <option key={m} value={m} />)}</datalist>
                                  <p className="text-[10px] text-gray-500 mt-2">Pick a suggestion or type any Gemini model id your key can use, then press Test Connection.</p>
                              </div>

                              {/* Test Connection */}
                              <div className="w-full flex items-center justify-between p-4 bg-white rounded-2xl border border-gray-200">
                                 <div className="text-sm font-mono text-gray-500">Service Connectivity</div>
                                 <button 
                                      onClick={testConnection} 
                                      disabled={isTesting}
                                      className={`px-4 py-2 rounded-xl font-bold text-xs uppercase transition-all flex items-center gap-2 ${testStatus === 'success' ? 'bg-success text-white' : testStatus === 'error' ? 'bg-error text-white' : 'bg-forest text-white hover:bg-orange'}`}
                                  >
                                      {isTesting ? <i className="ph-bold ph-spinner animate-spin"></i> : testStatus === 'success' ? <i className="ph-bold ph-check"></i> : testStatus === 'error' ? <i className="ph-bold ph-warning"></i> : <i className="ph-bold ph-lightning"></i>}
                                      {isTesting ? 'Testing...' : testStatus === 'success' ? 'Connected' : testStatus === 'error' ? 'Failed' : 'Test Connection'}
                                  </button>
                              </div>
                          </div>
                      </div>

                      <div className="border-t border-gray-100 pt-6">
                          <h3 className="font-serif text-xl text-forest mb-4 flex items-center gap-2">
                              <i className="ph-bold ph-floppy-disk text-gray-400"></i> Backup & Restore
                          </h3>
                          
                          {/* Last Backup Info */}
                          <div className="bg-blue-50 p-4 rounded-xl mb-4 flex items-center justify-between">
                              <div className="flex items-center gap-3">
                                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-500">
                                      <i className="ph-bold ph-shield-check text-xl"></i>
                                  </div>
                                  <div>
                                      <div className="text-[10px] font-bold uppercase text-blue-800 tracking-wider mb-0.5">
                                          Data Protection
                                      </div>
                                      <div className="text-xs text-blue-600/80 font-medium">
                                          {lastBackup ? `Last Backup: ${lastBackup}` : 'No backup created yet'}
                                      </div>
                                  </div>
                              </div>
                          </div>

                          <div className="grid grid-cols-2 gap-4">
                              <button onClick={handleBackupWrapper} className="py-4 bg-white border-2 border-forest/10 text-forest rounded-2xl font-bold text-sm uppercase hover:bg-forest hover:text-white transition-all shadow-sm flex flex-col items-center justify-center gap-2 group">
                                  <i className="ph-bold ph-download-simple text-xl group-hover:animate-bounce"></i> Save Backup
                              </button>
                              <div className="relative">
                                  <button onClick={() => fileRef.current?.click()} className="w-full h-full py-4 bg-white border-2 border-forest/10 text-forest rounded-2xl font-bold text-sm uppercase hover:bg-forest hover:text-white transition-all shadow-sm flex flex-col items-center justify-center gap-2">
                                      <i className="ph-bold ph-upload-simple text-xl"></i> Restore Backup
                                  </button>
                                  <input type="file" ref={fileRef} className="hidden" accept=".json" onChange={handleRestore} />
                              </div>
                          </div>
                      </div>

                      <div className="pt-4 border-t border-gray-100 text-center">
                          <button onClick={async () => { 
                              if(confirm('⚠️ WARNING: This will delete all your work permanently. Continue?')) { 
                                  await clearAllLocalData();
                                  window.location.reload(); 
                              } 
                          }} className="text-red-300 text-[10px] font-bold uppercase hover:text-red-600 transition-colors">
                              Factory Reset Application
                          </button>
                      </div>
                  </div>
              </div>
          </div>
      </div>
  );
};

export default SettingsView;
