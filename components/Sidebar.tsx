import React from 'react';

interface SidebarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  isCollapsed: boolean;
  toggleSidebar: () => void;
  projectName: string;
  onCloseProject: () => void;
  completionPercent: number;
}

const Sidebar: React.FC<SidebarProps> = ({ activeTab, setActiveTab, isCollapsed, toggleSidebar, projectName, onCloseProject, completionPercent }) => {
  const menuItems = [
      { id: 'strategy', label: 'Strategy', icon: 'ph-compass', tourId: 'tour-nav-strategy' },
      { id: 'structure', label: 'Structure', icon: 'ph-tree-structure' },
      { id: 'outline', label: 'Outline', icon: 'ph-list-checks', tourId: 'tour-nav-outline' },
      { id: 'write', label: 'Write', icon: 'ph-pen-nib', tourId: 'tour-nav-write' },
      { id: 'promote', label: 'Promote', icon: 'ph-megaphone' },
      { id: 'settings', label: 'Settings', icon: 'ph-gear', tourId: 'tour-nav-settings' },
  ];
  
  return (
      <div className={`
          w-full md:w-72 
          ${isCollapsed ? 'md:w-20' : 'md:w-72'} 
          bg-[#0A1F18] text-cream flex flex-col shrink-0 transition-all duration-300 shadow-2xl z-20 border-b md:border-b-0 md:border-r border-white/5 wf-sidebar
          ${isCollapsed ? 'h-16 md:h-full overflow-hidden' : 'h-auto md:h-full'}
      `}>
          {/* HEADER / LOGO SECTION */}
          <div className="h-20 md:h-32 flex flex-row md:flex-col items-center md:justify-center px-4 border-b border-white/5 shrink-0 relative justify-between sticky top-0 bg-[#0A1F18] z-20">
              <div className={`flex items-center transition-all duration-300 ${isCollapsed ? 'justify-center w-full' : 'gap-3 w-full'}`}>
                  {/* NEW LOGO ICON: Feather Circle (Small) */}
                  <div className={`bg-white rounded-full flex items-center justify-center shrink-0 transition-all duration-300 border-2 border-white/10 ${isCollapsed ? 'w-10 h-10' : 'w-10 h-10 md:w-12 md:h-12'}`}>
                      <i className="ph-duotone ph-feather text-forest text-xl md:text-2xl"></i>
                  </div>
                  
                  {/* Text Logo - Completely hidden from DOM when collapsed to prevent spacing issues */}
                  {!isCollapsed && (
                      <div className="flex flex-col md:items-start overflow-hidden animate-fade-in">
                          <div className="font-serif text-xl font-bold text-white tracking-wide truncate">Flowwriter</div>
                          {projectName ? (
                              <div className="text-[10px] uppercase tracking-wider text-white/40 mt-0.5 max-w-[150px] truncate" title={projectName}>
                                  {projectName}
                              </div>
                          ) : (
                              <div className="text-[9px] uppercase tracking-widest text-orange font-bold truncate">KDP Suite</div>
                          )}
                      </div>
                  )}
              </div>
              
              <button onClick={toggleSidebar} className="md:hidden text-white/50 hover:text-white p-2">
                  <i className={`ph-bold text-xl ${isCollapsed ? 'ph-list' : 'ph-x'}`}></i>
              </button>
          </div>
          
          {/* NAVIGATION ITEMS */}
          <nav className={`flex-1 px-3 py-6 space-y-2 overflow-y-auto ${isCollapsed ? 'hidden md:block' : 'block'}`}>
              {menuItems.map(item => (
                  <button 
                    key={item.id} 
                    id={item.tourId} 
                    onClick={() => { setActiveTab(item.id); if(window.innerWidth < 768) toggleSidebar(); }} 
                    className={`
                        w-full flex items-center h-12 rounded-xl transition-all duration-300 relative overflow-hidden group
                        ${activeTab === item.id ? 'bg-white/10 text-white shadow-inner border border-white/5' : 'text-white/40 hover:text-white hover:bg-white/5'} 
                        ${isCollapsed ? 'justify-center px-0' : 'px-4'}
                    `} 
                    title={isCollapsed ? item.label : ''}
                  >
                      {/* Icon */}
                      <i className={`ph-bold ${item.icon} shrink-0 transition-all duration-300 ${activeTab === item.id ? 'text-orange' : 'group-hover:text-orange'} ${isCollapsed ? 'text-2xl' : 'text-lg mr-4'}`}></i>
                      
                      {/* Text */}
                      {!isCollapsed && (
                          <span className="font-sans text-sm font-bold tracking-wide whitespace-nowrap animate-fade-in">{item.label}</span>
                      )}
                      
                      {/* Active Indicator Dot */}
                      {activeTab === item.id && (
                          <div className={`absolute w-1.5 h-1.5 bg-orange rounded-full shadow-[0_0_10px_rgba(199,93,44,0.8)] ${isCollapsed ? 'top-2 right-2' : 'right-3'}`}></div>
                      )}
                  </button>
              ))}
          </nav>

          {/* FOOTER ACTIONS */}
          <div className={`p-6 border-t border-white/5 space-y-4 shrink-0 ${isCollapsed ? 'hidden md:block' : 'block'}`}>
              {!isCollapsed && (
                  <>
                      <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden relative mb-2">
                          <div className="absolute top-0 left-0 h-full bg-gradient-to-r from-orange to-red-500 transition-all duration-500" style={{width: `${completionPercent}%`}}></div>
                      </div>
                      <div className="flex justify-between text-[10px] uppercase tracking-widest text-white/30 font-bold font-sans mb-4">
                          <span>Progress</span>
                          <span>{completionPercent}%</span>
                      </div>
                  </>
              )}

              <button onClick={onCloseProject} className={`w-full py-3 rounded-xl border border-white/5 hover:border-red-500/30 hover:bg-red-500/10 text-white/40 hover:text-red-300 transition-all flex items-center ${isCollapsed ? 'justify-center' : 'justify-center gap-2'}`} title="Close Project">
                  <i className={`ph-bold ph-sign-out ${isCollapsed ? 'text-xl' : 'text-lg'}`}></i>
                  {!isCollapsed && <span className="font-sans text-[10px] font-bold uppercase tracking-widest">Close</span>}
              </button>
              
              <button onClick={toggleSidebar} className="hidden md:flex w-full py-2 text-white/20 hover:text-white transition-colors justify-center">
                  <i className={`ph-bold ph-caret-right transition-transform ${!isCollapsed ? 'rotate-180' : ''}`}></i>
              </button>
          </div>
      </div>
  );
};

export default Sidebar;