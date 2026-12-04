import React, { useState, useRef, useEffect } from 'react';
import { useToast, useAlert } from '../contexts';
import { generateChatResponse, describeAIError } from '../services/aiService';

interface ChatMessage {
    role: 'user' | 'model';
    text: string;
}

interface ChatSidebarProps {
    isOpen: boolean;
    onClose: () => void;
    currentContent: string;
    onInsert: (text: string) => void;
    model: string;
    onOpenSettings: () => void;
}

const ChatSidebar: React.FC<ChatSidebarProps> = ({ isOpen, onClose, currentContent, onInsert, model, onOpenSettings }) => {
    const [messages, setMessages] = useState<ChatMessage[]>([
        { role: 'model', text: 'Hello! I\'m your AI Editor. I have read your current chapter. How can I help you improve it today?' }
    ]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const { addToast } = useToast();
    const { showAlert } = useAlert();

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    useEffect(() => {
        if (isOpen) {
            setTimeout(scrollToBottom, 100);
        }
    }, [messages, isOpen]);

    const handleSend = async () => {
        if (!input.trim()) return;
        
        const userMsg = input.trim();
        setInput('');
        
        const newMessages: ChatMessage[] = [...messages, { role: 'user', text: userMsg }];
        setMessages(newMessages);
        setIsLoading(true);

        try {
            const historyForApi = messages.map(m => ({
                role: m.role,
                parts: [{ text: m.text }]
            }));

            const responseText = await generateChatResponse(historyForApi, userMsg, currentContent, model);
            
            setMessages(prev => [...prev, { role: 'model', text: responseText }]);
        } catch (error: any) {
            const settingsAction = [{ label: "Open Settings", onClick: onOpenSettings, primary: true }];
            if (error.message === "QUOTA_EXCEEDED") {
                showAlert(
                    "Quota Limit Reached", 
                    "You have exceeded the free tier usage limits.\n\nOption 1: Wait. Free quotas often reset every minute or daily.\nOption 2: Upgrade. You can enable billing on your Google Cloud project to increase limits (please review Google's API pricing and policies beforehand).", 
                    "error", 
                    settingsAction
                );
                setMessages(prev => [...prev, { role: 'model', text: "[System] Quota Exceeded." }]);
            } else if (error.message === "INVALID_API_KEY" || error.message === "API_KEY_MISSING") {
                showAlert("Configuration Error", "Your Gemini API key is missing or incorrect. Add it in Settings.", "error", settingsAction);
                setMessages(prev => [...prev, { role: 'model', text: "[System] Invalid API Key." }]);
            } else {
                addToast("Chat Error: " + describeAIError(error), "error");
                setMessages(prev => [...prev, { role: 'model', text: "Sorry, I encountered an error. Please try again." }]);
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleClear = () => {
        if(confirm("Clear chat history?")) {
            setMessages([{ role: 'model', text: 'Chat cleared. I\'m ready to help!' }]);
        }
    };

    return (
        <div 
            className={`
                flex flex-col bg-white border-l border-gray-200
                
                /* CRITICAL FIX: Only animate relevant properties, NEVER animate 'position' or 'all' */
                transition-[width,transform,opacity] duration-300 ease-in-out
                
                /* --- MOBILE STYLES (Fixed Overlay) --- */
                fixed inset-y-0 right-0 z-[100] shadow-2xl w-full sm:w-96
                ${isOpen ? 'translate-x-0' : 'translate-x-full'}

                /* --- DESKTOP STYLES (Relative Flex Item) --- */
                /* Resetting fixed positioning to static/relative for desktop flow */
                md:relative md:inset-auto md:z-auto md:shadow-none md:transform-none
                ${isOpen 
                    ? 'md:w-96 md:translate-x-0 md:opacity-100' 
                    : 'md:w-0 md:opacity-0 md:overflow-hidden md:border-none'
                }
            `}
        >
            {/* Header */}
            <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50 shrink-0 h-16 w-full">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-orange/10 flex items-center justify-center text-orange">
                        <i className="ph-bold ph-chats"></i>
                    </div>
                    <div className="overflow-hidden">
                        <h3 className="font-serif font-bold text-forest whitespace-nowrap">AI Companion</h3>
                        <p className="text-[10px] text-gray-400 uppercase tracking-wider whitespace-nowrap">Context Aware</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button onClick={handleClear} className="text-gray-400 hover:text-red-500 p-2 rounded-lg hover:bg-red-50 transition-colors" title="Clear Chat">
                        <i className="ph-bold ph-trash"></i>
                    </button>
                    <button onClick={onClose} className="text-gray-400 hover:text-forest p-2 rounded-lg hover:bg-gray-200 transition-colors">
                        <i className="ph-bold ph-x"></i>
                    </button>
                </div>
            </div>

            {/* Messages Area - Ensure Width is handled */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50/50 w-full md:w-96">
                {messages.map((msg, idx) => (
                    <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div className={`max-w-[85%] rounded-2xl p-4 text-sm leading-relaxed shadow-sm relative group ${msg.role === 'user' ? 'bg-forest text-white rounded-br-none' : 'bg-white text-gray-700 border border-gray-100 rounded-bl-none'}`}>
                            {msg.role === 'model' && (
                                <div className="absolute -top-3 -left-2 w-6 h-6 bg-white border border-gray-200 rounded-full flex items-center justify-center text-orange text-xs shadow-sm">
                                    <i className="ph-bold ph-robot"></i>
                                </div>
                            )}
                            <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                            
                            {msg.role === 'model' && idx > 0 && (
                                <div className="mt-3 pt-3 border-t border-gray-100 flex justify-end">
                                    <button 
                                        onClick={() => onInsert(msg.text)} 
                                        className="text-[10px] font-bold uppercase tracking-wider text-orange hover:bg-orange/10 px-2 py-1 rounded transition-colors flex items-center gap-1"
                                    >
                                        <i className="ph-bold ph-arrow-left"></i> Insert
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
                {isLoading && (
                    <div className="flex justify-start">
                        <div className="bg-white px-4 py-3 rounded-2xl rounded-bl-none border border-gray-100 shadow-sm flex items-center gap-2">
                            <div className="w-2 h-2 bg-orange rounded-full animate-bounce"></div>
                            <div className="w-2 h-2 bg-orange rounded-full animate-bounce delay-75"></div>
                            <div className="w-2 h-2 bg-orange rounded-full animate-bounce delay-150"></div>
                        </div>
                    </div>
                )}
                <div ref={messagesEndRef} />
            </div>

            {/* Input Area */}
            <div className="p-4 bg-white border-t border-gray-100 shrink-0 w-full md:w-96">
                <div className="relative">
                    <textarea 
                        value={input}
                        onChange={(e) => setInput(e.target.value)}
                        onKeyDown={(e) => {
                            if(e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault();
                                handleSend();
                            }
                        }}
                        placeholder="Ask about your chapter..." 
                        className="w-full pl-4 pr-12 py-3 bg-gray-50 rounded-xl border border-gray-200 focus:border-orange outline-none text-sm resize-none max-h-32 min-h-[46px]"
                        rows={1}
                    />
                    <button 
                        onClick={handleSend}
                        disabled={isLoading || !input.trim()}
                        className="absolute right-2 bottom-2 w-8 h-8 bg-orange text-white rounded-lg flex items-center justify-center hover:bg-orange-hover disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md"
                    >
                        <i className="ph-bold ph-paper-plane-right text-xs"></i>
                    </button>
                </div>
                <div className="text-[10px] text-center text-gray-300 mt-2 font-medium">
                    AI reads your current chapter for context.
                </div>
            </div>
        </div>
    );
};

export default ChatSidebar;