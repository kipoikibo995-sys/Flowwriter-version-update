import { useState, useEffect } from 'react';

export const cleanJsonResponse = (responseText: string) => {
  // 1. Remove Markdown code blocks first
  const tick = String.fromCharCode(96);
  const triple = tick + tick + tick;
  const pattern = new RegExp(triple + "(json)?|" + triple, "g");
  let text = responseText.replace(pattern, "").trim();
  
  // 2. Find first '{' or '[' (Robust Extraction)
  const firstOpen = text.indexOf('{');
  const firstArray = text.indexOf('[');
  
  // If no JSON start found, return trimmed text
  if (firstOpen === -1 && firstArray === -1) return text;

  // Determine which starts first
  let start = -1;
  if (firstOpen !== -1 && firstArray !== -1) {
    start = firstOpen < firstArray ? firstOpen : firstArray;
  } else {
    start = firstOpen !== -1 ? firstOpen : firstArray;
  }
    
  // Determine end based on what started first
  const end = (start === firstOpen) 
    ? text.lastIndexOf('}') 
    : text.lastIndexOf(']');
    
  if (start !== -1 && end !== -1 && end > start) {
      return text.substring(start, end + 1);
  }
  
  return text;
};

// [NEW] Deep Cleaning Function for KDP HTML
export const cleanAndFormatHTML = (htmlString: string): string => {
  if (!htmlString) return "";
  
  try {
      // 1. Remove Markdown code blocks if AI wrapped them
      let cleanRaw = htmlString.replace(/```html/g, "").replace(/```/g, "");

      // 2. Parse into DOM
      const parser = new DOMParser();
      const doc = parser.parseFromString(cleanRaw, 'text/html');
      const body = doc.body;

      // 3. Recursive cleaning function
      const cleanNode = (node: Node) => {
          // Traverse backwards to safely remove children
          for (let i = node.childNodes.length - 1; i >= 0; i--) {
              cleanNode(node.childNodes[i]);
          }

          // Logic for Elements
          if (node.nodeType === Node.ELEMENT_NODE) {
              const el = node as HTMLElement;
              const tagName = el.tagName.toLowerCase();
              const textContent = el.textContent?.trim() || "";
              
              // Check for empty block elements (p, li, h1-h6)
              if (['p', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'div'].includes(tagName)) {
                  // If it has no text and no images/iframes, it's garbage.
                  if (textContent.length === 0 && el.querySelectorAll('img, iframe, hr').length === 0) {
                      el.remove();
                      return;
                  }
                  // [KDP FIX] Ensure List Items don't contain <p> tags inside (invalid HTML for some parsers)
                  if (tagName === 'li') {
                      const pChild = el.querySelector('p');
                      if (pChild) {
                          el.innerHTML = pChild.innerHTML; // Unwrap <p> inside <li>
                      }
                  }
              }

              // Unwrap useless spans or formatting tags if empty
              if (['strong', 'em', 'b', 'i', 'span'].includes(tagName)) {
                  if (textContent.length === 0) {
                      el.remove();
                  }
              }
              
              // [KDP FIX] Lists cannot be empty
              if (['ul', 'ol'].includes(tagName)) {
                  if (el.children.length === 0) {
                      el.remove();
                  }
              }
          }
      };

      cleanNode(body);
      return body.innerHTML;
  } catch (error) {
      console.error("HTML Cleaning Error:", error);
      return htmlString; // Return original if cleaning fails
  }
};

export const sanitizeFilename = (name: string) => {
  return (name || 'book').replace(/[^a-z0-9]/gi, '_').toLowerCase();
};

export const useLocalStorage = <T,>(key: string, val: T): [T, (value: T | ((val: T) => T)) => void] => {
  const [state, setState] = useState<T>(() => {
      try { const item = localStorage.getItem(key); return item ? JSON.parse(item) : val; } catch { return val; }
  });
  const setStoredState = (value: T | ((val: T) => T)) => {
      setState((prevState) => {
          const newState = value instanceof Function ? value(prevState) : value;
          try { localStorage.setItem(key, JSON.stringify(newState)); } catch {}
          return newState;
      });
  };
  return [state, setStoredState];
};

export const useBigData = <T,>(key: string, initialValue: T): [T, (value: T | ((val: T) => T)) => void, boolean] => {
  const [state, setState] = useState<T>(initialValue);
  const [loaded, setLoaded] = useState(false); 

  useEffect(() => {
      // Check for window.idbKeyval periodically if not immediately available (CDN race condition fix)
      let attempts = 0;
      const loadData = () => {
          if (typeof window !== 'undefined' && window.idbKeyval) {
              window.idbKeyval.get(key)
                  .then((val: any) => {
                      if (val !== undefined && val !== null) {
                          setState(val);
                      }
                      setLoaded(true);
                  })
                  .catch((err: any) => {
                      console.error("IDB Load Error:", err);
                      setLoaded(true);
                  });
          } else {
              // Retry for up to 2 seconds
              if (attempts < 10) {
                  attempts++;
                  setTimeout(loadData, 200);
              } else {
                   console.warn("IDB Library not loaded. Falling back to initial state.");
                   setLoaded(true);
              }
          }
      };
      
      loadData();
  }, [key]);

  const setStoredState = (value: T | ((val: T) => T)) => {
      setState((prevState) => {
          const newValue = value instanceof Function ? value(prevState) : value;
          
          if (typeof window !== 'undefined' && window.idbKeyval) {
              window.idbKeyval.set(key, newValue).catch((err: any) => console.error("IDB Save Error:", err));
          }
          return newValue;
      });
  };

  return [state, setStoredState, loaded];
};