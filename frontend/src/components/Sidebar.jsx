import { useState, useEffect } from "react";
import { getChats } from "../api";
import { Compass, Users, LayoutDashboard, MessageSquare, Home, User, Plus } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

function RecentChats({ currentSeekerId, onSelectChat, activeChatId }) {
  const [chats, setChats] = useState([]);

  useEffect(() => {
    if (!currentSeekerId) return;

    const fetchSidebarChats = () => {
      getChats()
        .then(setChats)
        .catch((err) => console.error("Sidebar chats error:", err));
    };

    fetchSidebarChats();
    const interval = setInterval(fetchSidebarChats, 5000);
    return () => clearInterval(interval);
  }, [currentSeekerId]);

  useEffect(() => {
    if (!activeChatId || chats.length === 0) return;
    const activeChatObj = chats.find(c => c.id === activeChatId);
    if (activeChatObj?.last_message) {
      localStorage.setItem("last_read_msg_" + activeChatId, String(activeChatObj.last_message.id));
    }
  }, [activeChatId, chats]);

  if (!currentSeekerId || chats.length === 0) return null;

  const sortedChats = [...chats].sort((a, b) => {
    const tA = a.last_message ? new Date(a.last_message.created_at).getTime() : 0;
    const tB = b.last_message ? new Date(b.last_message.created_at).getTime() : 0;
    return tB - tA;
  });

  return (
    <div className="mt-1" id="nav-tour-chats">
      <div className="flex items-center gap-1.5 mb-2 px-1 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
        <MessageSquare className="h-3 w-3 text-indigo-500 dark:text-indigo-400" />
        <span>Recent Chats</span>
      </div>
      <div className="space-y-1 max-h-[220px] overflow-y-auto pr-1 scrollbar-thin">
        {sortedChats.map((c) => {
          const isActive = activeChatId === c.id;
          const lastReadIdStr = localStorage.getItem("last_read_msg_" + c.id);
          const lastReadId = lastReadIdStr ? parseInt(lastReadIdStr) : 0;
          
          const isUnread = 
            !isActive && 
            c.last_message && 
            c.last_message.sender_id !== currentSeekerId && 
            (!lastReadId || c.last_message.id > lastReadId);

          return (
            <button
              key={c.id}
              onClick={() => {
                if (c.last_message) {
                  localStorage.setItem("last_read_msg_" + c.id, String(c.last_message.id));
                }
                onSelectChat(c);
              }}
              className={`w-full text-left p-2.5 rounded-xl text-[11px] flex items-start gap-2 transition-all cursor-pointer border ${
                isActive
                  ? "bg-gradient-to-r from-indigo-600 to-violet-600 text-white font-medium shadow-md shadow-indigo-200/30 border-transparent"
                  : isUnread
                    ? "bg-indigo-50/50 dark:bg-indigo-950/20 text-slate-900 dark:text-white border-indigo-100 dark:border-indigo-900/60 font-semibold"
                    : "text-slate-600 dark:text-slate-400 hover:bg-indigo-50/60 dark:hover:bg-indigo-950/40 hover:text-slate-800 dark:hover:text-slate-200 border-transparent hover:border-indigo-100/50 dark:hover:border-indigo-800/50"
              }`}
            >
              <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${
                isActive 
                  ? "bg-white" 
                  : isUnread
                    ? "bg-rose-500 animate-pulse"
                    : "bg-indigo-400 dark:bg-indigo-500 animate-pulse"
              }`} />
              <div className="min-w-0 flex-1">
                <div className={`truncate ${isUnread ? "font-bold text-slate-900 dark:text-slate-100" : "font-semibold"}`}>{c.other_user.name}</div>
                {c.last_message && (
                  <div className={`text-[10px] truncate mt-0.5 ${
                    isActive 
                      ? "text-indigo-100" 
                      : isUnread
                        ? "text-indigo-900/80 dark:text-indigo-300 font-semibold"
                        : "text-slate-400"
                  }`}>
                    {c.last_message.sender_id === "agent" ? "🤖 " : ""}
                    {c.last_message.text}
                  </div>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

const NAV_ITEMS = [
  { id: "home", label: "Home", icon: Home },
  { id: "search", label: "Search Flats", icon: Compass },
  { id: "match", label: "Match Seekers", icon: Users },
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "profile", label: "My Profile", icon: User },
];

export default function Sidebar({ currentSeekerId, onSelectChat, activeChatId, activeTab, onTabChange, onListFlat }) {
  return (
    <aside className="right-sidebar">
      {/* Navigation */}
      <div className="mb-4">
        <div className="flex items-center gap-1.5 mb-3 px-1 text-[10px] font-bold text-slate-400 uppercase tracking-widest">
          <span>Navigation</span>
        </div>
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <motion.button
                key={item.id}
                id={`nav-tour-${item.id}`}
                whileTap={{ scale: 0.97 }}
                onClick={() => onTabChange(item.id)}
                className={`right-nav-btn ${isActive ? "active" : ""}`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {isActive && (
                  <motion.div
                    layoutId="activeNav"
                    className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 bg-indigo-600 rounded-r-full"
                  />
                )}
              </motion.button>
            );
          })}
        </nav>
      </div>

      {/* Divider */}
      <div className="h-px bg-gradient-to-r from-transparent via-slate-200 to-transparent my-3" />

      {/* List Flat CTA */}
      {onListFlat && (
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={onListFlat}
          className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold text-[11px] uppercase tracking-wider rounded-xl transition-all shadow-md shadow-emerald-200/40 cursor-pointer mb-3"
        >
          <Plus className="h-3.5 w-3.5" />
          List Your Flat
        </motion.button>
      )}

      {/* Recent Chats */}
      <RecentChats
        currentSeekerId={currentSeekerId}
        onSelectChat={onSelectChat}
        activeChatId={activeChatId}
      />
    </aside>
  );
}
