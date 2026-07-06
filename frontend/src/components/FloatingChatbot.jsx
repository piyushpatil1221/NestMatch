import { useState, useRef, useEffect } from "react";
import { MessageSquare, X, Send, Bot, User, Loader2 } from "lucide-react";
import { sendChatMessage } from "../api";
import { motion, AnimatePresence } from "framer-motion";

export default function FloatingChatbot({ currentSeekerId, onUpdateListings }) {
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [chatHistory, setChatHistory] = useState([
    { role: "assistant", text: "Hey! I'm your NestMatch AI concierge. Ask me to change filters, find properties close to a metro, or help matching roommates!" }
  ]);
  const [sessionId] = useState(() => crypto.randomUUID());

  const bottomRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory]);

  const handleSend = async (e) => {
    e.preventDefault();
    const cleanMsg = message.trim();
    if (!cleanMsg) return;

    setMessage("");
    setLoading(true);
    setChatHistory(prev => [...prev, { role: "user", text: cleanMsg }]);

    try {
      const data = await sendChatMessage(cleanMsg, sessionId, currentSeekerId);

      setChatHistory(prev => [...prev, { role: "assistant", text: data.response }]);

      if (data.listings && data.listings.length > 0 && onUpdateListings) {
        onUpdateListings(data.listings, data.response);
      }
    } catch (err) {
      setChatHistory(prev => [...prev, { role: "assistant", text: String(err) }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-50">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 50, scale: 0.9 }}
            className="w-80 md:w-96 h-[450px] bg-white border border-slate-200 rounded-2xl shadow-xl flex flex-col overflow-hidden mb-4"
          >
            {/* Header */}
            <div className="p-4 bg-indigo-600 border-b border-indigo-700 flex justify-between items-center text-white">
              <div className="flex items-center gap-2">
                <Bot className="h-5 w-5" />
                <div>
                  <h4 className="font-bold text-sm">Concierge Assistant</h4>
                  <span className="text-[10px] text-indigo-100 block font-light">Powered by Gemini</span>
                </div>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="text-indigo-200 hover:text-white p-1 hover:bg-indigo-700 rounded-lg transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Chat Body */}
            <div className="flex-1 p-4 overflow-y-auto space-y-3 bg-slate-50/50">
              {chatHistory.map((chat, idx) => (
                <div
                  key={idx}
                  className={`flex gap-2 max-w-[85%] ${chat.role === "user" ? "ml-auto flex-row-reverse" : "mr-auto"}`}
                >
                  <div className={`p-2 rounded-xl flex-shrink-0 w-8 h-8 flex items-center justify-center border ${chat.role === "user"
                      ? "bg-indigo-50 border-indigo-100 text-indigo-650"
                      : "bg-white border-slate-200 text-slate-700"
                    }`}>
                    {chat.role === "user" ? <User className="h-4 w-4" /> : <Bot className="h-4 w-4" />}
                  </div>
                  <div className={`p-3 rounded-2xl text-xs leading-relaxed font-light ${chat.role === "user"
                      ? "bg-indigo-650 text-white rounded-tr-none"
                      : "bg-white text-slate-700 rounded-tl-none border border-slate-200 shadow-sm"
                    }`}>
                    {chat.text}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="flex gap-2 mr-auto max-w-[85%]">
                  <div className="p-2 rounded-xl bg-white border border-slate-200 text-indigo-600 w-8 h-8 flex items-center justify-center animate-spin">
                    <Loader2 className="h-4 w-4" />
                  </div>
                  <div className="p-3 bg-white text-slate-500 text-xs rounded-2xl rounded-tl-none border border-slate-200 shadow-sm flex items-center gap-1.5">
                    <span>Agents are grounding research...</span>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Footer Input */}
            <form onSubmit={handleSend} className="p-3 border-t border-slate-200 flex gap-2 bg-white">
              <input
                type="text"
                placeholder="Type a message (e.g. show flats in Powai)..."
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                disabled={loading}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 placeholder-slate-400 outline-none focus:border-indigo-500 focus:bg-white transition-all font-mono"
              />
              <button
                type="submit"
                disabled={loading || !message.trim()}
                className="p-2 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 text-white rounded-xl transition-colors"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        onClick={() => setIsOpen(!isOpen)}
        className="p-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-full shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-all"
      >
        <MessageSquare className="h-6 w-6" />
      </button>
    </div>
  );
}
