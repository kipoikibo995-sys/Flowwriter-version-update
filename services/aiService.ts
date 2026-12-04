
import { GoogleGenAI } from "@google/genai";
import { DEFAULT_MODEL } from "../constants";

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
    return undefined;
};

const handleGenAIError = (error: any): never => {
    const msg: string = error?.message || String(error);
    const lower = msg.toLowerCase();
    // The SDK's ApiError carries the HTTP status; fall back to the code embedded in the message.
    const status: number = typeof error?.status === 'number'
        ? error.status
        : Number((msg.match(/"code"\s*:\s*(\d{3})/) || [])[1] || 0);
    console.error("GenAI Error:", error);

    if (status === 429 || lower.includes('quota') || msg.includes('RESOURCE_EXHAUSTED')) {
        throw new Error("QUOTA_EXCEEDED");
    }
    if (status === 401 || status === 403 || lower.includes('api key') || lower.includes('api_key') || msg.includes('PERMISSION_DENIED')) {
        throw new Error("INVALID_API_KEY");
    }
    if (status === 404 || (lower.includes('model') && lower.includes('not found'))) {
        throw new Error("MODEL_NOT_FOUND");
    }
    if (status >= 500 || lower.includes('overloaded') || msg.includes('UNAVAILABLE')) {
        throw new Error("SERVER_ERROR");
    }
    if (lower.includes('fetch failed') || lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('load failed')) {
        throw new Error("NETWORK_ERROR");
    }
    throw new Error(msg);
};

// Turns the internal error codes into something a writer can act on.
export const describeAIError = (e: any): string => {
    switch (e?.message) {
        case "QUOTA_EXCEEDED": return "Quota limit reached. Wait a minute and try again, or enable billing on your Google Cloud project.";
        case "INVALID_API_KEY":
        case "API_KEY_MISSING": return "Your Gemini API key is missing or incorrect. Add it in Settings.";
        case "MODEL_NOT_FOUND": return "The selected AI model is not available for your key. Pick another model in Settings.";
        case "SERVER_ERROR": return "Google AI is temporarily overloaded. Please try again in a moment.";
        case "NETWORK_ERROR": return "Could not reach Google AI. Check your internet connection.";
        default: return e?.message || "Unknown error";
    }
};

// Config allow creative freedom for fiction writing
const SAFETY_SETTINGS = [
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_ONLY_HIGH' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_ONLY_HIGH' },
];

export const generateAIContent = async (
  prompt: string, 
  model = DEFAULT_MODEL,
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
  model = DEFAULT_MODEL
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

// Gemini expects history to start with a user turn and alternate user/model.
const sanitizeHistory = (history: { role: string; parts: { text: string }[] }[]) => {
  const out: typeof history = [];
  for (const h of history) {
    if (!h.parts?.[0]?.text) continue;
    if (out.length === 0 && h.role !== 'user') continue;
    if (out.length && out[out.length - 1].role === h.role) { out[out.length - 1] = h; continue; }
    out.push(h);
  }
  if (out.length && out[out.length - 1].role === 'user') out.pop();
  return out;
};

export const generateChatResponse = async (
  history: { role: string; parts: { text: string }[] }[],
  message: string,
  context: string,
  model = DEFAULT_MODEL
) => {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("API_KEY_MISSING");
  
  try {
      const ai = new GoogleGenAI({ apiKey: apiKey });
      
      const safeContext = context ? context.substring(0, 30000) : "No content written yet.";

      const chat = ai.chats.create({
        model: model,
        history: sanitizeHistory(history),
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
