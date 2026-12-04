
import React from 'react';
import { useToast, useJob, useAlert } from '../contexts';
import { generateAIContent, describeAIError } from '../services/aiService';
import { useBigData } from '../utils';
import { Type } from '@google/genai';
import LoadingOverlay from './LoadingOverlay';
import { Strategy, Metadata, Job } from '../types';

interface PromoteViewProps {
  strategy: Strategy;
  metadata: Metadata;
  model: string;
  setActiveTab: (tab: string) => void;
}

const socialSchema = {
    type: Type.ARRAY,
    items: { type: Type.STRING },
    description: "An array of 5 social media post strings, each with emojis and hashtags."
};

const emailSchema = {
    type: Type.ARRAY,
    items: {
        type: Type.OBJECT,
        properties: {
            subject: { type: Type.STRING, description: "A high-converting, curiosity-driven email subject line." },
            body: { type: Type.STRING, description: "The full email body, written to persuade readers to buy the book. Use paragraphs for readability." }
        },
        required: ["subject", "body"]
    },
    description: "An array of 3 email objects, each with a subject and body."
};


const PromoteView: React.FC<PromoteViewProps> = ({ strategy, metadata, model, setActiveTab }) => {
  const { activeJobs, startJob, updateJob, endJob } = useJob();
  const { showAlert } = useAlert();
  
  const [marketingData, setMarketingData] = useBigData<any>('wf_marketing_data', { social: null, email: null, amazon: null });
  
  const { addToast } = useToast();

  const handleGenerate = async (type: string) => {
      const jobId = `promote_${type}`;
      
      if (!strategy.topic) return addToast("Define Strategy first", "error");
      
      startJob(jobId, "Crafting Marketing Copy...");

      try {
          let prompt = "";
          let schema = null;
          const context = `Book Title: "${metadata.title}", Topic: "${strategy.topic}", Audience: "${strategy.audience}".`;
          
          if (type === 'social') {
              prompt = `Act as a Viral Social Media Marketer. ${context} Write 5 engaging and scroll-stopping posts for Facebook & Instagram to promote this book.`;
              schema = socialSchema;
          } else if (type === 'email') {
              prompt = `Act as an expert Email Marketer. ${context} Write a sequence of 3 high-converting emails to send to a mailing list to announce and sell this book.`;
              schema = emailSchema;
          } else if (type === 'amazon') {
              prompt = `Act as KDP SEO Specialist. ${context} Write a compelling Amazon Book Description using HTML tags (<b>, <h2>, <ul>). Return just the raw HTML string, do not wrap in markdown.`;
          }
          
          const res = await generateAIContent(prompt, model, schema);
          
          let data = res;
          if (type !== 'amazon') {
              try {
                  data = JSON.parse(res);
              } catch (e) {
                  console.error("Failed to parse JSON even with schema:", e);
                  data = res; // Fallback to raw response
              }
          }

          // Merge new data with existing data
          setMarketingData((prev: any) => ({...prev, [type]: data}));
          addToast("Content Generated!", "success");
      } catch (e: any) {
          const settingsAction = [{ label: "Check Settings", onClick: () => setActiveTab('settings'), primary: true }];
          
          if (e.message === "QUOTA_EXCEEDED") {
              showAlert(
                  "Quota Limit Reached", 
                  "You have exceeded the free tier usage limits.\n\nOption 1: Wait. Free quotas often reset every minute or daily.\nOption 2: Upgrade. You can enable billing on your Google Cloud project to increase limits (please review Google's API pricing and policies beforehand).", 
                  "error", 
                  settingsAction
              );
          } else if (e.message === "INVALID_API_KEY" || e.message === "API_KEY_MISSING") {
              showAlert("Configuration Error", "Your Gemini API key is missing or incorrect. Add it in Settings.", "error", settingsAction);
          } else {
              addToast("Error: " + describeAIError(e), "error");
          }
      } finally {
          endJob(jobId);
      }
  };

  const copyToClipboard = (text: string) => { navigator.clipboard.writeText(text); addToast("Copied to clipboard", "success"); };
  
  const jobs = Object.values(activeJobs) as Job[];
  const currentJob = jobs.find((job) => job.id.startsWith('promote_'));

  return (
      <div className="flex-1 p-8 animate-fade-in overflow-y-auto pb-32">
          {currentJob && currentJob.isRunning && <LoadingOverlay message={currentJob.message} />}
          
          <div className="max-w-4xl mx-auto space-y-8">
              <h2 className="font-serif text-4xl text-forest text-center mb-8">Viral Marketing Suite</h2>
              <div className="bg-white p-6 rounded-3xl shadow-paper grid grid-cols-1 md:grid-cols-3 gap-4">
                  <button onClick={() => handleGenerate('social')} disabled={!!currentJob} className="p-4 rounded-xl border-2 border-forest/10 hover:border-orange hover:bg-orange/5 transition-all text-left group">
                      <i className="ph-bold ph-facebook-logo text-3xl text-blue-600 mb-2 group-hover:scale-110 transition-transform block"></i>
                      <div className="font-bold text-forest">Social Posts</div>
                      <div className="text-xs text-forest/50">Generate 5 viral posts</div>
                  </button>
                  <button onClick={() => handleGenerate('email')} disabled={!!currentJob} className="p-4 rounded-xl border-2 border-forest/10 hover:border-orange hover:bg-orange/5 transition-all text-left group">
                      <i className="ph-bold ph-envelope text-3xl text-red-500 mb-2 group-hover:scale-110 transition-transform block"></i>
                      <div className="font-bold text-forest">Email Swipes</div>
                      <div className="text-xs text-forest/50">3 High-converting emails</div>
                  </button>
                  <button onClick={() => handleGenerate('amazon')} disabled={!!currentJob} className="p-4 rounded-xl border-2 border-forest/10 hover:border-orange hover:bg-orange/5 transition-all text-left group">
                      <i className="ph-bold ph-amazon-logo text-3xl text-orange mb-2 group-hover:scale-110 transition-transform block"></i>
                      <div className="font-bold text-forest">KDP Description</div>
                      <div className="text-xs text-forest/50">SEO optimized HTML</div>
                  </button>
              </div>
              
              {(marketingData.social || marketingData.email || marketingData.amazon) && (
                   <div className="text-right">
                       <button onClick={() => { if(confirm("Clear all generated marketing content?")) setMarketingData({ social: null, email: null, amazon: null }); }} className="text-xs text-red-400 hover:text-red-600 font-bold uppercase">
                           Clear All Results
                       </button>
                   </div>
              )}

              {marketingData?.social && (
                  <div className="bg-white p-8 rounded-3xl shadow-paper animate-fade-in">
                      <h3 className="font-bold text-forest uppercase tracking-widest text-sm mb-6 border-b pb-2">Social Media Posts</h3>
                      <div className="space-y-6">
                          {Array.isArray(marketingData.social) ? marketingData.social.map((post: string, i: number) => (
                              <div key={i} className="bg-gray-50 p-4 rounded-xl relative group">
                                  <button onClick={() => copyToClipboard(post)} className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 bg-white p-2 rounded-lg shadow text-xs font-bold uppercase hover:text-orange transition-all">Copy</button>
                                  <p className="whitespace-pre-wrap text-sm text-gray-700">{post}</p>
                              </div>
                          )) : <p>{marketingData.social}</p>}
                      </div>
                  </div>
              )}
              {marketingData?.email && (
                  <div className="bg-white p-8 rounded-3xl shadow-paper animate-fade-in">
                      <h3 className="font-bold text-forest uppercase tracking-widest text-sm mb-6 border-b pb-2">Email Campaigns</h3>
                      <div className="space-y-6">
                          {Array.isArray(marketingData.email) ? marketingData.email.map((email: any, i: number) => (
                              <div key={i} className="bg-gray-50 p-6 rounded-xl border border-gray-100 relative group">
                                  <button onClick={() => copyToClipboard(`Subject: ${email.subject}\n\n${email.body}`)} className="absolute top-4 right-4 opacity-0 group-hover:opacity-100 bg-white p-2 rounded-lg shadow text-xs font-bold uppercase hover:text-orange transition-all">Copy All</button>
                                  <div className="mb-2 font-bold text-forest"><span className="text-orange">Subject:</span> {email.subject}</div>
                                  <div className="whitespace-pre-wrap text-sm text-gray-600">{email.body}</div>
                              </div>
                          )) : <p>{JSON.stringify(marketingData.email)}</p>}
                      </div>
                  </div>
              )}
              {marketingData?.amazon && (
                  <div className="bg-white p-8 rounded-3xl shadow-paper animate-fade-in">
                      <div className="flex justify-between items-center mb-6 border-b pb-2">
                          <h3 className="font-bold text-forest uppercase tracking-widest text-sm">Amazon Description (HTML)</h3>
                          <button onClick={() => copyToClipboard(marketingData.amazon)} className="bg-orange text-white px-3 py-1 rounded text-xs font-bold uppercase">Copy HTML</button>
                      </div>
                      <div className="bg-gray-900 text-gray-300 p-4 rounded-xl font-mono text-xs overflow-x-auto mb-4">{marketingData.amazon}</div>
                      <div className="bg-gray-50 p-4 rounded-xl border border-gray-200">
                          <div className="text-xs text-gray-400 uppercase mb-2">Preview:</div>
                          <div dangerouslySetInnerHTML={{__html: marketingData.amazon}} className="prose prose-sm max-w-none text-gray-700"></div>
                      </div>
                  </div>
              )}
          </div>
      </div>
  );
};

export default PromoteView;
