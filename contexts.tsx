import React, { useState, useContext, createContext, ReactNode } from 'react';
import { Job } from './types';

// --- TOAST CONTEXT ---
export const ToastContext = createContext<{ addToast: (msg: string, type: 'info' | 'success' | 'error') => void }>({ addToast: () => {} });
export const useToast = () => useContext(ToastContext);

export const ToastProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<{ id: number; message: string; type: string }[]>([]);
  const addToast = (message: string, type = 'info') => {
      const id = Date.now(); setToasts(prev => [...prev, { id, message, type }]);
      setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), 3000);
  };
  return (
      <ToastContext.Provider value={{ addToast }}>{children}
          <div className="absolute top-6 right-6 z-[2147483647] flex flex-col gap-3 pointer-events-none toast-container">
              {toasts.map(t => (
                  <div key={t.id} className={`pointer-events-auto animate-fade-in text-white px-6 py-3 rounded-xl shadow-paper flex items-center gap-3 text-sm font-medium border-l-4 ${t.type === 'success' ? 'bg-forest border-success' : t.type === 'error' ? 'bg-forest border-error' : 'bg-forest border-orange'}`}>
                      <i className={`ph-bold text-lg ${t.type === 'success' ? 'ph-check-circle text-success' : t.type === 'error' ? 'ph-warning-circle text-error' : 'ph-info text-orange'}`}></i> {t.message}
                  </div>
              ))}
          </div>
      </ToastContext.Provider>
  );
};

// --- ALERT CONTEXT ---
export interface AlertAction {
    label: string;
    onClick: () => void;
    primary?: boolean;
}

interface AlertState {
    isOpen: boolean;
    title: string;
    message: string;
    type: 'error' | 'warning' | 'info';
    actions: AlertAction[];
}

export const AlertContext = createContext<{ 
    showAlert: (title: string, message: string, type?: 'error' | 'warning' | 'info', actions?: AlertAction[]) => void;
    closeAlert: () => void;
}>({ showAlert: () => {}, closeAlert: () => {} });

export const useAlert = () => useContext(AlertContext);

export const AlertProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [alert, setAlert] = useState<AlertState>({ isOpen: false, title: '', message: '', type: 'info', actions: [] });

    const showAlert = (title: string, message: string, type: 'error' | 'warning' | 'info' = 'info', actions: AlertAction[] = []) => {
        setAlert({ isOpen: true, title, message, type, actions });
    };

    const closeAlert = () => setAlert(prev => ({ ...prev, isOpen: false }));

    return (
        <AlertContext.Provider value={{ showAlert, closeAlert }}>
            {children}
            {alert.isOpen && (
                <div className="fixed inset-0 z-[2147483647] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-white/20 transform scale-100 transition-all relative">
                        
                        {/* CLOSE BUTTON (X) */}
                        <button 
                            onClick={closeAlert} 
                            className="absolute top-4 right-4 w-8 h-8 rounded-full bg-white/50 hover:bg-gray-100 text-gray-400 hover:text-gray-600 flex items-center justify-center transition-all z-10"
                            title="Close"
                        >
                            <i className="ph-bold ph-x text-lg"></i>
                        </button>

                        {/* Header */}
                        <div className={`p-6 border-b border-gray-100 flex items-center gap-4 ${alert.type === 'error' ? 'bg-red-50' : alert.type === 'warning' ? 'bg-orange/10' : 'bg-blue-50'}`}>
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center shrink-0 ${alert.type === 'error' ? 'bg-red-100 text-red-500' : alert.type === 'warning' ? 'bg-orange/20 text-orange' : 'bg-blue-100 text-blue-500'}`}>
                                <i className={`ph-bold text-2xl ${alert.type === 'error' ? 'ph-warning-octagon' : alert.type === 'warning' ? 'ph-warning' : 'ph-info'}`}></i>
                            </div>
                            <div className="pr-6">
                                <h3 className={`font-serif text-xl font-bold ${alert.type === 'error' ? 'text-red-800' : alert.type === 'warning' ? 'text-orange-900' : 'text-blue-800'}`}>{alert.title}</h3>
                            </div>
                        </div>
                        
                        {/* Body */}
                        <div className="p-6">
                            <p className="text-gray-600 leading-relaxed text-sm whitespace-pre-wrap">{alert.message}</p>
                        </div>

                        {/* Footer / Actions */}
                        <div className="p-4 bg-gray-50 border-t border-gray-100 flex justify-end gap-3">
                            {alert.actions.length > 0 ? (
                                alert.actions.map((action, idx) => (
                                    <button 
                                        key={idx}
                                        onClick={() => { action.onClick(); closeAlert(); }}
                                        className={`px-5 py-2.5 rounded-xl font-bold uppercase text-xs tracking-wide transition-all ${
                                            action.primary 
                                                ? (alert.type === 'error' ? 'bg-red-500 text-white hover:bg-red-600' : 'bg-forest text-white hover:bg-orange') 
                                                : 'bg-white border border-gray-300 text-gray-500 hover:bg-gray-100'
                                        }`}
                                    >
                                        {action.label}
                                    </button>
                                ))
                            ) : (
                                <button onClick={closeAlert} className="px-6 py-2.5 bg-gray-200 text-gray-700 hover:bg-gray-300 rounded-xl font-bold uppercase text-xs">
                                    Close
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </AlertContext.Provider>
    );
};

// --- JOB CONTEXT ---
interface JobContextType {
  activeJobs: Record<string, Job>;
  startJob: (id: string, message: string) => void;
  updateJob: (id: string, progress: number, message?: string) => void;
  endJob: (id: string) => void;
  getJob: (id: string) => Job | undefined;
}

export const JobContext = createContext<JobContextType>({ 
  activeJobs: {}, 
  startJob: () => {}, 
  updateJob: () => {}, 
  endJob: () => {},
  getJob: () => undefined
});

export const useJob = () => useContext(JobContext);

export const JobProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [activeJobs, setActiveJobs] = useState<Record<string, Job>>({});

  const startJob = (id: string, message: string) => {
    setActiveJobs(prev => ({
      ...prev,
      [id]: { id, isRunning: true, message, progress: 0 }
    }));
  };

  const updateJob = (id: string, progress: number, message?: string) => {
    setActiveJobs(prev => {
      if (!prev[id]) return prev;
      return {
        ...prev,
        [id]: { ...prev[id], progress, message: message || prev[id].message }
      };
    });
  };

  const endJob = (id: string) => {
    setActiveJobs(prev => {
      const newState = { ...prev };
      delete newState[id];
      return newState;
    });
  };

  const getJob = (id: string) => activeJobs[id];

  return (
    <JobContext.Provider value={{ activeJobs, startJob, updateJob, endJob, getJob }}>
      {children}
    </JobContext.Provider>
  );
};