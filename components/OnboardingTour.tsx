import React, { useEffect, useState, useRef } from 'react';

export interface TourStep {
  targetId: string;
  title: string;
  content: string;
  position: 'top' | 'bottom' | 'left' | 'right';
  action?: () => void; // Trigger action when step starts (e.g., switch tab)
}

interface OnboardingTourProps {
  steps: TourStep[];
  isOpen: boolean;
  onComplete: () => void;
  onSkip: () => void;
  currentStepIndex: number;
  setCurrentStepIndex: (idx: number) => void;
}

const OnboardingTour: React.FC<OnboardingTourProps> = ({ 
  steps, isOpen, onComplete, onSkip, currentStepIndex, setCurrentStepIndex 
}) => {
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const step = steps[currentStepIndex];

  // Logic to find the element and calculate position
  useEffect(() => {
    if (!isOpen) return;

    // Execute step action (like switching tabs)
    if (step.action) step.action();

    // Small delay to allow UI to update (e.g. tab switch animation) before finding element
    const timer = setTimeout(() => {
        const element = document.getElementById(step.targetId);
        if (element) {
            setTargetRect(element.getBoundingClientRect());
            setIsVisible(true);
            element.scrollIntoView({ behavior: 'smooth', block: 'center' });
        } else {
            console.warn(`Tour target #${step.targetId} not found.`);
            // If element not found, auto skip to next after a delay? Or just stay.
        }
    }, 400);

    return () => clearTimeout(timer);
  }, [currentStepIndex, isOpen, step]);

  // Handle Resize
  useEffect(() => {
      const handleResize = () => {
          const element = document.getElementById(step.targetId);
          if (element) setTargetRect(element.getBoundingClientRect());
      };
      window.addEventListener('resize', handleResize);
      return () => window.removeEventListener('resize', handleResize);
  }, [step]);

  if (!isOpen || !targetRect) return null;

  // Calculate Tooltip Position
  const getTooltipStyle = () => {
      const gap = 15;
      const base = { position: 'absolute' as 'absolute' };
      
      switch (step.position) {
          case 'right': return { ...base, top: targetRect.top, left: targetRect.right + gap };
          case 'left': return { ...base, top: targetRect.top, right: window.innerWidth - targetRect.left + gap };
          case 'bottom': return { ...base, top: targetRect.bottom + gap, left: targetRect.left };
          case 'top': return { ...base, bottom: window.innerHeight - targetRect.top + gap, left: targetRect.left };
          default: return base;
      }
  };

  const handleNext = () => {
      if (currentStepIndex < steps.length - 1) {
          setIsVisible(false);
          setCurrentStepIndex(currentStepIndex + 1);
      } else {
          onComplete();
      }
  };

  return (
      <div className="fixed inset-0 z-[100000] pointer-events-none">
          {/* Backdrop with "hole" using clip-path could be complex. 
              Instead, we use a simple dark overlay and highlight the target with a border box. */}
          
          {/* Dark Overlay */}
          <div className="absolute inset-0 bg-black/50 transition-opacity duration-500" style={{ opacity: isVisible ? 1 : 0 }}></div>

          {/* Target Highlighter Box */}
          <div 
              className="absolute border-4 border-orange rounded-xl shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] transition-all duration-500 ease-in-out box-content pointer-events-none"
              style={{
                  top: targetRect.top - 4,
                  left: targetRect.left - 4,
                  width: targetRect.width,
                  height: targetRect.height,
                  opacity: isVisible ? 1 : 0
              }}
          >
              <div className="absolute -inset-1 border border-white/50 rounded-xl animate-pulse"></div>
          </div>

          {/* Tooltip Card */}
          <div 
              className="bg-white p-6 rounded-2xl shadow-2xl w-80 max-w-[90vw] pointer-events-auto transition-all duration-500 ease-in-out"
              style={{
                  ...getTooltipStyle(),
                  opacity: isVisible ? 1 : 0,
                  transform: isVisible ? 'translateY(0)' : 'translateY(10px)'
              }}
          >
              {/* Arrow */}
              <div className={`absolute w-4 h-4 bg-white transform rotate-45 
                  ${step.position === 'right' ? 'top-6 -left-2' : ''}
                  ${step.position === 'left' ? 'top-6 -right-2' : ''}
                  ${step.position === 'bottom' ? '-top-2 left-6' : ''}
                  ${step.position === 'top' ? '-bottom-2 left-6' : ''}
              `}></div>

              <div className="relative">
                  <div className="flex justify-between items-center mb-3">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-orange bg-orange/10 px-2 py-1 rounded">
                          Step {currentStepIndex + 1}/{steps.length}
                      </span>
                      <button onClick={onSkip} className="text-gray-400 hover:text-gray-600 text-xs font-bold uppercase">Skip</button>
                  </div>
                  
                  <h3 className="font-serif text-xl text-forest font-bold mb-2">{step.title}</h3>
                  <p className="text-sm text-gray-600 leading-relaxed mb-6">{step.content}</p>

                  <div className="flex justify-end gap-2">
                      <button 
                          onClick={handleNext}
                          className="px-6 py-2 bg-forest text-white rounded-xl font-bold uppercase text-xs hover:bg-orange transition-all shadow-lg flex items-center gap-2"
                      >
                          {currentStepIndex === steps.length - 1 ? 'Finish Tour' : 'Next Step'}
                          <i className="ph-bold ph-arrow-right"></i>
                      </button>
                  </div>
              </div>
          </div>
      </div>
  );
};

export default OnboardingTour;