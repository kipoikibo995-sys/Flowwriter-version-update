import React, { useState, useMemo, ReactNode, Component, Suspense, lazy } from 'react';
import Sidebar from './components/Sidebar';
import WelcomeScreen from './components/WelcomeScreen';
import StrategyView from './components/StrategyView';
import StructureView from './components/StructureView';
import OutlineView from './components/OutlineView';
// The editor (TipTap) is the heaviest screen, so it is loaded only when opened.
const EditorView = lazy(() => import('./components/EditorView'));
import PromoteView from './components/PromoteView';
import SettingsView from './components/SettingsView';
import OnboardingTour, { TourStep } from './components/OnboardingTour';
import { KDP_TEMPLATES, PLAN_LIMITS, DEFAULT_MODEL } from './constants';
import { useLocalStorage, useBigData, sanitizeFilename, clearAllLocalData, deleteBigData, downloadBlob } from './utils';
import { Strategy, StrategyData, Metadata, Chapter, FrontMatterItem, BackMatterItem, Job } from './types';
import { ToastProvider, AlertProvider, JobProvider, useToast } from './contexts';

// Error Boundary
interface ErrorBoundaryProps { children?: ReactNode; }
interface ErrorBoundaryState { hasError: boolean; errorInfo: string; }

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorInfo: "" };
  }

  static getDerivedStateFromError(error: any): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }
  
  componentDidCatch(error: any, errorInfo: any) { 
      console.error("Critical App Error:", error, errorInfo);
      this.setState({ errorInfo: error.toString() });
  }
  
  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-[99999] bg-canvas flex items-center justify-center flex-col gap-6 p-8 text-center">
          <div className="w-20 h-20 bg-red-100 text-red-500 rounded-full flex items-center justify-center text-3xl mb-2">
              <i className="ph-bold ph-warning-octagon"></i>
          </div>
          <h2 className="font-serif text-3xl text-forest">Something went wrong.</h2>
          <p className="text-gray-500 max-w-md">The application encountered an unexpected error. Your saved work is stored in this browser and should still be there after a reload.</p>
          <div className="bg-white p-4 rounded-xl border border-red-100 text-red-500 text-xs font-mono max-w-lg overflow-auto max-h-32 text-left w-full">
              {this.state.errorInfo}
          </div>
          <div className="flex gap-4">
              <button onClick={() => window.location.reload()} className="px-8 py-3 bg-forest text-white rounded-xl font-bold uppercase hover:bg-orange transition-all shadow-lg">
                Reload Application
              </button>
              <button onClick={() => { if(window.confirm("Are you sure? This will delete ALL local projects.")) { clearAllLocalData().then(() => window.location.reload()); } }} className="px-8 py-3 bg-white border border-gray-300 text-gray-500 rounded-xl font-bold uppercase hover:bg-red-50 hover:text-red-500 transition-all">
                Factory Reset
              </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

const AppContent: React.FC = () => {
  const [activeTab, setActiveTab] = useLocalStorage('wf_tab', 'strategy');
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [model, setModel] = useLocalStorage('wf_ai_model', DEFAULT_MODEL);
  const { addToast } = useToast();
  const [projectName, setProjectName] = useLocalStorage('wf_project_name', '');
  
  // LICENSE & PLAN STATE
  const [licenseKey, setLicenseKey] = useLocalStorage('wf_license_key', '');
  
  // Calculate Current Plan
  const currentPlan = useMemo(() => {
      if (licenseKey === PLAN_LIMITS.KEYS.PREMIUM) return PLAN_LIMITS.PREMIUM;
      if (licenseKey === PLAN_LIMITS.KEYS.PRO) return PLAN_LIMITS.PRO;
      return PLAN_LIMITS.REGULAR;
  }, [licenseKey]);

  // Tour State
  const [tourCompleted, setTourCompleted] = useLocalStorage('wf_tour_completed', false);
  const [showTour, setShowTour] = useState(false);
  const [tourStep, setTourStep] = useState(0);

  // Use the loaded flag from useBigData to prevent race conditions
  const [strategy, setStrategy, strategyLoaded] = useBigData<Strategy>('wf_strat', { topic: '', audience: '' });
  const [strategyData, setStrategyData, strategyDataLoaded] = useBigData<StrategyData | null>('wf_strat_data', null);
  const [metadata, setMetadata, metadataLoaded] = useBigData<Metadata>('wf_meta', { title: '', author: '' });
  const [chapters, setChapters, chaptersLoaded] = useBigData<Chapter[]>('wf_chaps', []);
  
  const [frontMatter, setFrontMatter, frontLoaded] = useBigData<FrontMatterItem[]>('wf_front_list', [
      { id: 'titlePage', label: 'Title Page', enabled: true, content: KDP_TEMPLATES.titlePage(projectName, '') },
      { id: 'copyright', label: 'Copyright', enabled: true, content: KDP_TEMPLATES.copyright(projectName, '') },
      { id: 'toc', label: 'Table of Contents', enabled: true, content: KDP_TEMPLATES.toc() }
  ]);
  const [backMatter, setBackMatter, backLoaded] = useBigData<BackMatterItem[]>('wf_back_list', [
      { id: 'aboutAuthor', label: 'About Author', enabled: true, content: KDP_TEMPLATES.aboutAuthor('') }
  ]);

  const [editorActiveId, setEditorActiveId] = useState<string | number | null>(null);
  const [showCloseModal, setShowCloseModal] = useState(false);

  // Critical Data Loading Check
  const isDataLoaded = strategyLoaded && strategyDataLoaded && metadataLoaded && chaptersLoaded && frontLoaded && backLoaded;

  // Define Tour Steps dynamically
  const tourSteps: TourStep[] = [
    { targetId: 'tour-nav-strategy', title: 'Your Roadmap', content: 'Start here! Define your niche and analyze the market.', position: 'right', action: () => setActiveTab('strategy') },
    { targetId: 'tour-hot-niche', title: 'Quick Start', content: 'Select a proven "Hot Niche" to instantly populate your ideas.', position: 'bottom', action: () => setActiveTab('strategy') },
    { targetId: 'tour-strategy-topic', title: 'Define Topic', content: 'Or enter your own topic. Be specific for better analysis.', position: 'top', action: () => setActiveTab('strategy') },
    { targetId: 'tour-strategy-generate', title: 'Generate Blueprint', content: 'Let AI research the market and create a full winning strategy.', position: 'top', action: () => setActiveTab('strategy') },
    { targetId: 'tour-nav-outline', title: 'Build Chapters', content: 'Generate a detailed chapter-by-chapter outline.', position: 'right', action: () => setActiveTab('outline') },
    { targetId: 'tour-nav-write', title: 'Write Content', content: 'The main editor where AI writes your book chapter by chapter.', position: 'right', action: () => setActiveTab('write') },
    { targetId: 'tour-nav-settings', title: 'Settings', content: 'Manage your backups and application settings here.', position: 'right', action: () => setActiveTab('settings') },
  ];

  const updateContent = (id: string | number, content: string, type: 'chapter' | 'front' | 'back') => {
      // FIX: Use String() conversion to ensure "123" matches 123
      if (type === 'chapter') setChapters((prev: Chapter[]) => prev.map((c: Chapter) => String(c.id) === String(id) ? {...c, content} : c));
      else if (type === 'front') setFrontMatter((prev: FrontMatterItem[]) => prev.map((i: FrontMatterItem) => i.id === id ? {...i, content} : i));
      else setBackMatter((prev: BackMatterItem[]) => prev.map((i: BackMatterItem) => i.id === id ? {...i, content} : i));
  };

  // Saving new book details also refreshes the stock front/back matter pages,
  // but only the ones the author has not edited by hand.
  const updateMetadata = (next: Metadata) => {
      const prev = metadata;
      setMetadata(next);
      if (next.title !== prev.title && next.title) setProjectName(next.title);
      const swap = (id: string, make: (t: string, a: string) => string) => (i: FrontMatterItem) =>
          i.id === id && i.content === make(prev.title || projectName, prev.author) ? { ...i, content: make(next.title, next.author) } : i;
      setFrontMatter((list: FrontMatterItem[]) => list.map(swap('titlePage', KDP_TEMPLATES.titlePage)).map(swap('copyright', KDP_TEMPLATES.copyright)));
      setBackMatter((list: BackMatterItem[]) => list.map(swap('aboutAuthor', (_t, a) => KDP_TEMPLATES.aboutAuthor(a))));
  };

  const updateChapterMeta = (id: string | number, meta: Partial<Chapter>) => {
      // FIX: Use String() conversion to ensure updates are applied correctly regardless of ID type
      setChapters((prev: Chapter[]) => prev.map((c: Chapter) => String(c.id) === String(id) ? {...c, ...meta} : c));
  };

  const safeChapters = chapters || [];
  const startedChapters = safeChapters.filter((c: Chapter) => c.content && c.content.length > 200).length;
  const totalChapters = safeChapters.length || 1; 
  const completionPercent = Math.round((startedChapters / totalChapters) * 100);

  const handleBackup = () => {
      const data = { app: 'flowwriter', version: 2, projectName, strategy, strategyData, metadata, chapters, frontMatter, backMatter, timestamp: Date.now() };
      downloadBlob(new Blob([JSON.stringify(data)], {type: 'application/json'}), `${sanitizeFilename(projectName || 'Project')}_Backup_${Date.now()}.json`);
  };

  // Returns false when the file is not a Flowwriter backup, so nothing gets overwritten by junk.
  const handleRestore = (data: any): boolean => {
      const looksValid = data && typeof data === 'object' && !Array.isArray(data)
          && (typeof data.projectName === 'string' || Array.isArray(data.chapters))
          && (data.chapters === undefined || Array.isArray(data.chapters));
      if (!looksValid) return false;

      const name = (typeof data.projectName === 'string' && data.projectName.trim()) || data.metadata?.title || 'Restored Project';
      const chaps = (Array.isArray(data.chapters) ? data.chapters : [])
          .filter((c: any) => c && typeof c === 'object')
          .map((c: any, i: number) => ({ ...c, id: c.id ?? `chap_${Date.now()}_${i}`, title: String(c.title ?? ''), summary: String(c.summary ?? ''), content: String(c.content ?? '') }));

      setProjectName(name);
      setStrategy({ topic: '', audience: '', ...(data.strategy || {}) });
      setStrategyData(data.strategyData || null);
      setMetadata({ title: name, author: '', ...(data.metadata || {}) });
      setChapters(chaps);
      if (Array.isArray(data.frontMatter)) setFrontMatter(data.frontMatter);
      if (Array.isArray(data.backMatter)) setBackMatter(data.backMatter);
      setEditorActiveId(null);
      return true;
  };

  const loadProjectFile = (file: File, onDone?: (ok: boolean) => void) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
          let ok = false;
          try { ok = handleRestore(JSON.parse(ev.target?.result as string)); } catch { ok = false; }
          addToast(ok ? "Project Restored Successfully!" : "This file is not a valid Flowwriter backup.", ok ? "success" : "error");
          onDone?.(ok);
      };
      reader.onerror = () => { addToast("Could not read the file.", "error"); onDone?.(false); };
      reader.readAsText(file);
  };

  const handleNewProject = (name: string, author = '') => {
      setProjectName(name);
      setStrategy({ topic: '', audience: '' });
      setStrategyData(null);
      setMetadata({ title: name, author });
      setChapters([]);
      setEditorActiveId(null);
      deleteBigData('wf_marketing_data'); // marketing copy belongs to the previous book
      
      setFrontMatter([
          { id: 'titlePage', label: 'Title Page', enabled: true, content: KDP_TEMPLATES.titlePage(name, author) },
          { id: 'copyright', label: 'Copyright', enabled: true, content: KDP_TEMPLATES.copyright(name, author) },
          { id: 'toc', label: 'Table of Contents', enabled: true, content: KDP_TEMPLATES.toc() }
      ]);
      setBackMatter([
          { id: 'aboutAuthor', label: 'About Author', enabled: true, content: KDP_TEMPLATES.aboutAuthor(author) }
      ]);
      setActiveTab('strategy');

      if (!tourCompleted) {
        setTimeout(() => setShowTour(true), 1000);
      }
  };

  const handleCloseProject = () => {
       setShowCloseModal(true);
  };

  const confirmClose = (shouldSave: boolean) => {
      if (shouldSave) {
          handleBackup();
      }
      setTimeout(() => {
          setProjectName('');
          setShowCloseModal(false);
      }, shouldSave ? 500 : 0);
  };

  // Loading Screen for Database
  if (!isDataLoaded && projectName) {
    return (
      <div className="flex items-center justify-center h-full w-full bg-canvas flex-col gap-4">
        <div className="wf-loader-lg border-orange border-b-transparent"></div>
        <div className="text-forest font-bold uppercase tracking-widest text-sm animate-pulse">Loading Database...</div>
      </div>
    );
  }

  return (
      <div className="flex flex-col md:flex-row h-full w-full relative overflow-hidden bg-canvas wf-main-ui">
          <div className="wf-blob wf-blob-1"></div>
          <div className="wf-blob wf-blob-2"></div>

          {/* ONBOARDING TOUR */}
          <OnboardingTour 
             isOpen={showTour}
             steps={tourSteps}
             currentStepIndex={tourStep}
             setCurrentStepIndex={setTourStep}
             onSkip={() => { setShowTour(false); setTourCompleted(true); }}
             onComplete={() => { setShowTour(false); setTourCompleted(true); addToast("You're ready to write! Enjoy Flowwriter.", "success"); }}
          />

          {showCloseModal && (
              <div className="fixed inset-0 z-[99999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                  <div className="bg-white rounded-3xl shadow-2xl p-8 max-w-md w-full text-center border-2 border-white/50 relative overflow-hidden">
                      <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-orange to-forest"></div>
                      <div className="w-20 h-20 bg-orange/10 rounded-full flex items-center justify-center mx-auto mb-6 text-orange text-3xl shadow-inner"><i className="ph-fill ph-floppy-disk"></i></div>
                      <h3 className="font-serif text-3xl text-forest mb-3">Save Progress?</h3>
                      <p className="text-gray-500 mb-8 leading-relaxed text-sm">You are about to close <strong>"{projectName}"</strong>.<br/>Do you want to download a backup file?</p>
                      <div className="space-y-3">
                          <button onClick={() => confirmClose(true)} className="w-full py-4 bg-forest text-white rounded-2xl font-bold uppercase tracking-widest hover:bg-orange transition-all shadow-lg flex items-center justify-center gap-3 group"><i className="ph-bold ph-download-simple group-hover:animate-bounce"></i> Save & Close</button>
                          <button onClick={() => confirmClose(false)} className="w-full py-4 bg-white border-2 border-gray-100 text-gray-400 rounded-2xl font-bold uppercase tracking-widest hover:border-red-200 hover:text-red-500 hover:bg-red-50 transition-all">Don't Save</button>
                      </div>
                      <button onClick={() => setShowCloseModal(false)} className="mt-6 text-xs font-bold text-gray-300 hover:text-forest uppercase tracking-widest transition-colors">Cancel</button>
                  </div>
              </div>
          )}
          
          {!projectName ? (
              <WelcomeScreen onNewProject={handleNewProject} onLoadProject={(file) => loadProjectFile(file)} />
          ) : (
              <>
                  <Sidebar 
                      activeTab={activeTab} 
                      setActiveTab={setActiveTab} 
                      isCollapsed={isCollapsed} 
                      toggleSidebar={() => setIsCollapsed(!isCollapsed)} 
                      projectName={projectName} 
                      onCloseProject={handleCloseProject}
                      completionPercent={completionPercent} 
                  />
                  {/* FIX: Removed h-full, kept flex-1 min-h-0 for proper flex sizing */}
                  <main className="flex-1 min-h-0 w-full relative bg-canvas flex flex-col overflow-hidden">
                      <ErrorBoundary>
                        <Suspense fallback={<div className="flex-1 flex items-center justify-center"><div className="wf-loader-lg"></div></div>}>
                          {activeTab === 'strategy' && <StrategyView strategy={strategy} setStrategy={setStrategy} strategyData={strategyData} setStrategyData={setStrategyData} setActiveTab={setActiveTab} model={model || DEFAULT_MODEL} />}
                          {activeTab === 'structure' && <StructureView frontMatter={frontMatter} setFrontMatter={setFrontMatter} backMatter={backMatter} setBackMatter={setBackMatter} chapters={chapters} setActiveTab={setActiveTab} />}
                          {activeTab === 'outline' && <OutlineView strategy={strategy} chapters={chapters} setChapters={setChapters} setActiveTab={setActiveTab} setEditorActiveId={setEditorActiveId} model={model || DEFAULT_MODEL} currentPlan={currentPlan} />}
                          {activeTab === 'write' && <EditorView chapters={chapters} updateContent={updateContent} updateChapterMeta={updateChapterMeta} frontMatter={frontMatter} backMatter={backMatter} metadata={metadata} strategy={strategy} activeId={editorActiveId} setActiveId={setEditorActiveId} model={model || DEFAULT_MODEL} setActiveTab={setActiveTab} currentPlan={currentPlan} />}
                          {activeTab === 'promote' && <PromoteView strategy={strategy} metadata={metadata} model={model || DEFAULT_MODEL} setActiveTab={setActiveTab} />}
                          {activeTab === 'settings' && <SettingsView onBackup={handleBackup} onRestoreFile={(f) => loadProjectFile(f)} model={model || DEFAULT_MODEL} setModel={setModel} metadata={metadata} setMetadata={updateMetadata} currentPlan={currentPlan} onEnterLicense={(key) => setLicenseKey(key)} />}
                        </Suspense>
                      </ErrorBoundary>
                  </main>
              </>
          )}
      </div>
  );
};

const App: React.FC = () => {
    return (
        <ToastProvider>
            <AlertProvider>
                <JobProvider>
                    <AppContent />
                </JobProvider>
            </AlertProvider>
        </ToastProvider>
    );
};

export default App;