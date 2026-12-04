import { useState, useEffect, useRef, useCallback } from 'react';
import { get as idbGet, set as idbSet, del as idbDel, clear as idbClear } from 'idb-keyval';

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
  // Latest value, so functional updates never work from a stale render.
  const stateRef = useRef<T>(initialValue);
  // True once the caller wrote a value; a late IndexedDB read must not overwrite it.
  const dirtyRef = useRef(false);

  useEffect(() => {
      let cancelled = false;
      idbGet(key)
          .then((val) => {
              if (cancelled || dirtyRef.current) return;
              if (val !== undefined && val !== null) {
                  stateRef.current = val as T;
                  setState(val as T);
              }
          })
          .catch((err) => console.error("IDB Load Error:", err))
          .finally(() => { if (!cancelled) setLoaded(true); });
      return () => { cancelled = true; };
  }, [key]);

  const setStoredState = useCallback((value: T | ((val: T) => T)) => {
      const newValue = value instanceof Function ? value(stateRef.current) : value;
      stateRef.current = newValue;
      dirtyRef.current = true;
      setState(newValue);
      idbSet(key, newValue).catch((err) => console.error("IDB Save Error:", err));
  }, [key]);

  return [state, setStoredState, loaded];
};

// Remove every locally stored project (IndexedDB + localStorage).
export const clearAllLocalData = async () => {
  try { await idbClear(); } catch (err) { console.error("IDB Clear Error:", err); }
  localStorage.clear();
};

export const deleteBigData = (key: string) => idbDel(key).catch((err) => console.error("IDB Delete Error:", err));

export const downloadBlob = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const countWords = (html: string) => {
  if (!html) return 0;
  const text = html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ');
  return text.split(/\s+/).filter(w => w.length > 0).length;
};

export const escapeHtml = (s: string) => (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
