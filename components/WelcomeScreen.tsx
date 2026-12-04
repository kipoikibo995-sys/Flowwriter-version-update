import React, { useState, useRef } from 'react';

interface WelcomeScreenProps {
  onNewProject: (name: string, author?: string) => void;
  onLoadProject: (file: File) => void;
}

const WelcomeScreen: React.FC<WelcomeScreenProps> = ({ onNewProject, onLoadProject }) => {
  const [name, setName] = useState("");
  const [author, setAuthor] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const handleCreate = () => { if(!name.trim()) return; onNewProject(name.trim(), author.trim()); };
  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; if(file) onLoadProject(file); e.target.value = ''; };
  return (
      <div className="flex-1 flex items-center justify-center p-6 bg-canvas relative overflow-hidden">
          {/* Background Blobs (Reverted to Original) */}
          <div className="wf-blob wf-blob-1"></div>
          <div className="wf-blob wf-blob-2"></div>
          
          <div className="w-full max-w-2xl bg-white/80 backdrop-blur-sm p-12 rounded-[40px] shadow-paper relative z-10 text-center animate-fade-in border border-white/60">
              
              {/* NEW LOGO DESIGN: Feather & Circle */}
              <div className="mb-10 flex flex-col items-center">
                <div className="relative mb-4">
                    <div className="absolute inset-0 bg-gradient-to-tr from-brand to-aqua rounded-full blur-md opacity-50"></div>
                    <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center shadow-xl border-4 border-white relative z-10 group transition-transform duration-500 hover:scale-105">
                         <div className="w-20 h-20 rounded-full bg-aqua flex items-center justify-center">
                            <i className="ph-duotone ph-feather text-5xl text-ink group-hover:text-brand transition-colors"></i>
                         </div>
                         <div className="absolute bottom-0 right-0 bg-brand text-white rounded-full w-7 h-7 flex items-center justify-center border-2 border-white shadow-sm">
                             <i className="ph-bold ph-plus text-xs"></i>
                         </div>
                    </div>
                </div>
                
                <h1 className="font-serif text-5xl text-ink mb-2 font-bold tracking-tight">
                    Flowwriter
                </h1>
                <p className="text-ink/60 text-sm font-sans tracking-wide uppercase">Professional Authoring Suite</p>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center mt-8">
                  <div className="space-y-4 text-left">
                      <label className="font-bold text-ink text-sm uppercase tracking-wider ml-1">New Project</label>
                      <input 
                        value={name} 
                        onChange={e => setName(e.target.value)} 
                        placeholder="Enter Book Title..." 
                        className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-brand/20 focus:bg-white rounded-2xl outline-none font-serif text-lg text-ink transition-all shadow-inner placeholder-gray-400" 
                        onKeyDown={e => e.key === 'Enter' && handleCreate()} 
                      />
                      <input 
                        value={author} 
                        onChange={e => setAuthor(e.target.value)} 
                        placeholder="Author name (optional)" 
                        className="w-full px-6 py-3 bg-gray-50 border-2 border-transparent focus:border-brand/20 focus:bg-white rounded-2xl outline-none text-sm text-ink transition-all shadow-inner placeholder-gray-400" 
                        onKeyDown={e => e.key === 'Enter' && handleCreate()} 
                      />
                      <button 
                        onClick={handleCreate} 
                        disabled={!name.trim()} 
                        className="w-full py-4 bg-ink text-white rounded-2xl font-bold uppercase tracking-widest hover:bg-brand transition-all shadow-lg hover:shadow-brand/20 disabled:opacity-50 disabled:cursor-not-allowed transform hover:-translate-y-1"
                      >
                        Start Writing
                      </button>
                  </div>
                  
                  <div className="space-y-4 md:border-l md:border-gray-100 md:pl-8 relative text-left flex flex-col justify-center h-full">
                      <label className="font-bold text-gray-400 text-sm uppercase tracking-wider ml-1">Continue</label>
                      <button onClick={() => fileRef.current?.click()} className="group w-full py-4 px-6 bg-white border-2 border-gray-100 hover:border-brand/30 text-gray-500 rounded-2xl font-bold uppercase tracking-widest hover:text-brand transition-all hover:shadow-lg flex items-center justify-between">
                        <span>Open File</span>
                        <i className="ph-bold ph-upload-simple text-lg group-hover:-translate-y-1 transition-transform"></i>
                      </button>
                      <input type="file" ref={fileRef} className="hidden" accept=".json" onChange={handleFile} />
                  </div>
              </div>
          </div>
          
          <div className="absolute bottom-8 text-ink/20 text-[10px] uppercase tracking-widest font-bold">
             v12.0 &bull; Intelligent Authoring
          </div>
      </div>
  );
};

export default WelcomeScreen;