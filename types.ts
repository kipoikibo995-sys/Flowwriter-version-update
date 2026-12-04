
export interface Chapter {
  id: number | string;
  title: string;
  summary: string;
  content: string;
  enabled?: boolean;
  aiGenerationCount?: number;
}

export interface FrontMatterItem {
  id: string;
  label: string;
  enabled: boolean;
  content: string;
}

export interface BackMatterItem extends FrontMatterItem {}

export interface Strategy {
  topic: string;
  audience: string;
  finalTitle?: string;
}

export interface StrategyData {
  niche_score: number;
  score_reasoning: string;
  market_analysis?: string[];
  reader_persona?: {
    pain?: string;
    pain_points?: string;
    desire?: string;
    desires?: string;
  };
  titles?: string[];
  suggested_titles?: string[];
  keywords?: string[];
  kdp_keywords?: string[];
  categories?: string[];
  description?: string;
  book_description?: string;
}

export interface Metadata {
  title: string;
  author: string;
}

// [NEW] Global Job State for persistent loading screens
export interface Job {
  id: string;
  isRunning: boolean;
  message: string;
  progress: number;
}

declare global {
  interface Window {
    idbKeyval: any;
    htmlDocx: any;
    saveAs: any;
    pdfjsLib: any;
  }
}