import React from 'react';

interface LoadingOverlayProps {
  message: string;
  progress?: number;
  onCancel?: () => void;
  variant?: 'standard' | 'vip'; // New prop
}

const LoadingOverlay: React.FC<LoadingOverlayProps> = ({ message, progress, onCancel, variant = 'standard' }) => {
  
  // --- VIP / PREMIUM LOADING SCREEN ---
  if (variant === 'vip') {
    return (
      <div className="fixed inset-0 z-[2147483647] bg-[#050505] flex flex-col items-center justify-center animate-fade-in overflow-hidden">
          {/* Background Ambient Effects */}
          <div className="absolute top-[-20%] left-[-10%] w-[500px] h-[500px] bg-purple-900/20 rounded-full blur-[120px] animate-pulse"></div>
          <div className="absolute bottom-[-20%] right-[-10%] w-[500px] h-[500px] bg-orange-900/20 rounded-full blur-[120px] animate-pulse delay-1000"></div>
          <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/stardust.png')] opacity-20"></div>

          <div className="relative z-10 flex flex-col items-center w-full max-w-lg px-6">
              {/* Premium Icon Animation */}
              <div className="relative mb-10">
                  <div className="absolute inset-0 bg-gradient-to-r from-yellow-400 to-orange-500 blur-xl opacity-30 animate-pulse rounded-full"></div>
                  <div className="w-24 h-24 rounded-2xl bg-gradient-to-br from-[#1a1a1a] to-black border border-white/10 flex items-center justify-center shadow-2xl relative z-10">
                      <i className="ph-fill ph-magic-wand text-4xl text-transparent bg-clip-text bg-gradient-to-r from-yellow-200 to-amber-500 animate-bounce"></i>
                  </div>
                  {/* Rotating Rings */}
                  <div className="absolute inset-[-10px] border border-yellow-500/20 rounded-full w-[calc(100%+20px)] h-[calc(100%+20px)] animate-[spin_10s_linear_infinite]"></div>
                  <div className="absolute inset-[-20px] border border-yellow-500/10 rounded-full w-[calc(100%+40px)] h-[calc(100%+40px)] animate-[spin_15s_linear_infinite_reverse]"></div>
              </div>

              <h3 className="font-serif text-3xl md:text-4xl text-transparent bg-clip-text bg-gradient-to-r from-yellow-100 via-yellow-300 to-amber-500 mb-3 font-bold text-center tracking-wide drop-shadow-sm">
                  AI Authoring Engine
              </h3>
              
              <p className="text-gray-400 font-mono text-sm mb-8 text-center border-b border-white/10 pb-4 w-full">
                  <span className="text-yellow-500 mr-2">{'>>>'}</span>
                  {message}
                  <span className="animate-blink">_</span>
              </p>
              
              {typeof progress === 'number' && (
                  <div className="w-full relative group">
                      <div className="flex justify-between text-xs font-bold text-yellow-600 uppercase tracking-[0.2em] mb-2">
                          <span>Progress</span>
                          <span>{Math.round(progress)}%</span>
                      </div>
                      <div className="w-full bg-gray-900 rounded-full h-3 overflow-hidden border border-white/5 relative shadow-[0_0_10px_rgba(0,0,0,0.5)_inset]">
                          {/* Shimmer Effect */}
                          <div className="absolute top-0 bottom-0 left-0 right-0 bg-gradient-to-r from-transparent via-white/10 to-transparent w-full -translate-x-full animate-[shimmer_2s_infinite]"></div>
                          
                          <div 
                              className="h-full rounded-full transition-all duration-300 ease-out relative" 
                              style={{ 
                                  width: `${progress}%`,
                                  background: 'linear-gradient(90deg, #b45309 0%, #f59e0b 50%, #fbbf24 100%)',
                                  boxShadow: '0 0 20px rgba(245, 158, 11, 0.4)'
                              }}
                          >
                             <div className="absolute right-0 top-0 bottom-0 w-[2px] bg-white/50 blur-[1px]"></div>
                          </div>
                      </div>
                      <p className="text-[10px] text-gray-500 mt-4 text-center italic">
                          Generating high-quality content. Please keep this window open.
                      </p>
                  </div>
              )}
              
              {onCancel && (
                  <button 
                    onClick={onCancel}
                    className="mt-12 px-6 py-2 rounded-full border border-red-900/50 text-red-700 hover:text-red-400 hover:border-red-500/50 font-bold uppercase text-[10px] tracking-widest transition-all cursor-pointer hover:bg-red-950/30"
                  >
                    Abort Sequence
                  </button>
              )}
          </div>
      </div>
    );
  }

  // --- STANDARD LOADING SCREEN ---
  return (
    <div className="fixed inset-0 z-[2147483647] bg-black/80 backdrop-blur-md flex flex-col items-center justify-center animate-fade-in cursor-wait">
        <div className="bg-white p-10 rounded-3xl shadow-2xl flex flex-col items-center max-w-sm text-center mx-4 border border-white/20 w-full relative">
            <div className="wf-loader-lg mb-6 border-orange border-b-transparent"></div>
            <h3 className="font-serif text-2xl text-forest mb-2 font-bold animate-pulse">{message}</h3>
            
            {typeof progress === 'number' && (
                <div className="w-full mt-4">
                    <div className="w-full bg-gray-100 rounded-full h-4 mb-2 overflow-hidden shadow-inner border border-gray-200">
                        <div className="bg-gradient-to-r from-orange to-red-500 h-full rounded-full transition-all duration-300 ease-out flex items-center justify-end" style={{ width: `${progress}%` }}>
                        </div>
                    </div>
                    <p className="text-xs text-orange font-bold uppercase tracking-widest">{Math.round(progress)}% Completed</p>
                </div>
            )}
            
            <p className="text-xs text-gray-400 uppercase tracking-widest font-bold mt-4 mb-6">AI is writing your book... Do not close window.</p>
            
            {onCancel && (
                <button 
                  onClick={onCancel}
                  className="px-6 py-2 rounded-xl border-2 border-red-100 text-red-500 hover:bg-red-50 hover:border-red-500 font-bold uppercase text-xs transition-all cursor-pointer z-50"
                >
                  Stop & Discard Progress
                </button>
            )}
        </div>
    </div>
  );
};

export default LoadingOverlay;