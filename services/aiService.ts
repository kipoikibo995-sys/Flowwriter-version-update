
import { GoogleGenAI } from "@google/genai";

// Helper to get key from storage or env
const getApiKey = () => {
    if (typeof window !== 'undefined') {
        const stored = localStorage.getItem('wf_google_api_key');
        if (stored) {
            // Attempt to handle both raw strings and JSON-stringified values from hooks
            try {
                const parsed = JSON.parse(stored);
                // If it was a simple string saved via JSON.stringify
                if (typeof parsed === 'string') return parsed;
                // If it's the raw key (not JSON) JSON.parse might throw or return number etc, but here we assume string key
                return stored; 
            } catch (e) {
                // If parse fails, it's likely a raw string
                return stored;
            }
        }
    }
    return process.env.API_KEY;
};

const handleGenAIError = (error: any) => {
    const msg = error.message || error.toString();
    console.error("GenAI Error:", error);

    // Check for Quota Exceeded (429)
    if (msg.includes('429') || msg.toLowerCase().includes('quota') || msg.includes('RESOURCE_EXHAUSTED')) {
        // Extract retry time if available from logs, otherwise default
        throw new Error("QUOTA_EXCEEDED");
    }
    
    // Check for Invalid Key (400/403)
    if (msg.includes('400') || msg.includes('401') || msg.includes('403') || msg.toLowerCase().includes('api key') || msg.includes('PERMISSION_DENIED')) {
        throw new Error("INVALID_API_KEY");
    }

    // Check for Server Errors (5xx)
    if (msg.includes('503') || msg.includes('500') || msg.toLowerCase().includes('overloaded') || msg.toLowerCase().includes('internal')) {
        throw new Error("SERVER_ERROR");
    }

    // Check for Network Errors
    if (msg.toLowerCase().includes('fetch failed') || msg.toLowerCase().includes('network') || msg.includes('Failed to fetch')) {
        throw new Error("NETWORK_ERROR");
    }
    
    throw new Error(msg); 
}

// Config allow creative freedom for fiction writing
const SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
];

export const generateAIContent = async (
  prompt: string, 
  model = "gemini-3-flash-preview",
  responseSchema?: any,
  apiKeyOverride?: string
) => {
  const apiKey = apiKeyOverride || getApiKey();
  if (!apiKey) throw new Error("API_KEY_MISSING");
  
  try {
      const ai = new GoogleGenAI({ apiKey: apiKey });
      
      const config: any = {
          safetySettings: SAFETY_SETTINGS
      };
      
      if (responseSchema) {
          config.responseMimeType = "application/json";
          config.responseSchema = responseSchema;
      }

      const response = await ai.models.generateContent({
        model: model,
        contents: prompt,
        config: config
      });
      return response.text || "";
  } catch (error) {
      handleGenAIError(error);
      return ""; // Should be unreachable due to throw
  }
};

export const generateAIContentStream = async function* (
  prompt: string, 
  model = "gemini-3-flash-preview"
) {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("API_KEY_MISSING");
  
  try {
      const ai = new GoogleGenAI({ apiKey: apiKey });
      
      const config: any = {
          safetySettings: SAFETY_SETTINGS
      };

      const responseStream = await ai.models.generateContentStream({
        model: model,
        contents: prompt,
        config: config
      });

      for await (const chunk of responseStream) {
        if (chunk.text) {
          yield chunk.text;
        }
      }
  } catch (error) {
      handleGenAIError(error);
  }
};

export const generateChatResponse = async (
  history: { role: string; parts: { text: string }[] }[],
  message: string,
  context: string,
  model = "gemini-3-flash-preview"
) => {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("API_KEY_MISSING");
  
  try {
      const ai = new GoogleGenAI({ apiKey: apiKey });
      
      const safeContext = context ? context.substring(0, 30000) : "No content written yet.";

      const chat = ai.chats.create({
        model: model,
        history: history,
        config: {
          safetySettings: SAFETY_SETTINGS as any,
          systemInstruction: `You are a helpful Book Editor and Co-author. 
          You are assisting the user in writing a book.
          
          CONTEXT OF CURRENT CHAPTER (The text the user is currently working on):
          """
          ${safeContext}
          """
          
          INSTRUCTIONS:
          1. Answer the user's questions about the plot, characters, or style based on the context above.
          2. If asked to write or rewrite, provide the text clearly.
          3. Be concise, encouraging, and professional.
          `,
        }
      });

      const response = await chat.sendMessage({ message });
      return response.text || "";
  } catch (error) {
      handleGenAIError(error);
      return "";
  }
};
