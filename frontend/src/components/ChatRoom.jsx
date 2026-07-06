import { useState, useEffect, useRef } from "react";
import { getChatMessages, sendGroupMessage, deleteChat, getChatDetails, updateChatMessage, contactOwner } from "../api";
import { Send, Loader2, User, Sparkles, Phone, Mail, ArrowLeft, Trash2, X, Heart, CheckCircle2, Link as LinkIcon } from "lucide-react";
import { motion, AnimatePresence, useMotionValue, useTransform } from "framer-motion";

function SharedFlatCard({ msg, flat, currentSeekerId, otherUser, onVote }) {
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-120, 120], [-8, 8]);
  const opacity = useTransform(x, [-120, -60, 0, 60, 120], [0.6, 1, 1, 1, 0.6]);
  const likeOpacity = useTransform(x, [0, 50], [0, 1]);
  const rejectOpacity = useTransform(x, [-50, 0], [1, 0]);

  const [sendingInquiry, setSendingInquiry] = useState(false);
  const [inquirySuccess, setInquirySuccess] = useState(false);
  const [inquiryError, setInquiryError] = useState("");

  try {
    const otherId = otherUser?.id || "";
    const otherName = String(otherUser?.name || "Co-Seeker");

    const myVote = flat?.feedback?.[currentSeekerId];
    const otherVote = otherId ? flat?.feedback?.[otherId] : undefined;
    const isRejected = myVote === "rejected" || otherVote === "rejected";
    const isMutualLike = myVote === "liked" && otherVote === "liked";

    const handleContactOwner = async () => {
      setSendingInquiry(true);
      setInquiryError("");
      try {
        const msgText = `Hi! Both myself and my co-seeker ${otherName} liked your flat '${flat?.title || ""}'. We are very interested in scheduling a viewing!`;
        await contactOwner(flat?.id || "", msgText);
        setInquirySuccess(true);
      } catch (err) {
        console.error(err);
        setInquiryError("Failed to send inquiry to owner.");
      } finally {
        setSendingInquiry(false);
      }
    };

    const rentValue = Number(flat?.rent) || 0;
    const formattedRent = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0
    }).format(rentValue);

    // Determine rejected message
    let rejectMessage = "";
    if (isRejected) {
      if (myVote === "rejected" && otherVote === "rejected") {
        rejectMessage = "Both rejected this flat";
      } else if (myVote === "rejected") {
        rejectMessage = "You did not like this flat";
      } else {
        rejectMessage = `${otherName.split(" ")[0]} did not like this flat`;
      }
    }

    const isDirect = !!(flat?.id && typeof flat.id === "string" && (flat.id.startsWith("LST") || flat.id.startsWith("LST_USR"))) || flat?.source_website === "NestMatch Direct";

    // ─── DECIDED STATE (STATIC) ───
    if (isRejected || isMutualLike) {
      return (
        <div className={`w-full max-w-[280px] my-3 overflow-hidden rounded-3xl border border-slate-150 bg-white shadow-lg relative flex flex-col mx-auto transition-all ${isRejected ? "opacity-60 grayscale-[35%]" : ""
          }`}>
          <div key="static" className="flex-1 flex flex-col">
            <div className="relative h-32 bg-slate-100 shrink-0">
              <img
                src={flat?.image_url || "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80"}
                alt={flat?.title || ""}
                className="w-full h-full object-cover pointer-events-none"
              />
            </div>

            <div className="p-3.5 flex-1 flex flex-col justify-between">
              <div>
                <div className="flex justify-between items-start gap-1">
                  <h4 className="font-extrabold text-[11px] text-slate-800 line-clamp-1 leading-tight">{flat?.title || ""}</h4>
                  <span className="text-[10px] font-black text-indigo-650 shrink-0">{formattedRent}</span>
                </div>
                <p className="text-[9px] text-slate-400 mt-0.5">📍 {flat?.locality || ""}</p>
              </div>

              <div className="flex gap-1 mt-2.5 shrink-0">
                <span className="px-1.5 py-0.5 bg-slate-50 border border-slate-150 rounded text-[8px] text-slate-500 font-semibold">{flat?.bhk || 0} BHK</span>
                <span className="px-1.5 py-0.5 bg-slate-50 border border-slate-150 rounded text-[8px] text-slate-500 font-semibold truncate max-w-[80px]">{flat?.furnishing || ""}</span>
              </div>
            </div>
          </div>

          {/* Vote & Buttons Section */}
          <div className="border-t border-slate-100 p-3 bg-slate-50/50 flex flex-col gap-2 shrink-0">
            {isRejected ? (
              <div className="py-2.5 text-center text-red-500 font-extrabold text-[10px] uppercase tracking-wide bg-red-50 border border-red-100 rounded-xl">
                ❌ {rejectMessage}
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <div className="py-1.5 text-center text-emerald-700 font-extrabold text-[9px] uppercase tracking-wider bg-emerald-50 border border-emerald-100 rounded-xl">
                  🎉 Mutual Match! Both like this
                </div>
                {isDirect ? (
                  inquirySuccess ? (
                    <div className="py-2 bg-emerald-500 text-white rounded-xl text-center text-[9px] font-extrabold flex items-center justify-center gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      Inquiry Sent!
                    </div>
                  ) : (
                    <button
                      onClick={handleContactOwner}
                      disabled={sendingInquiry}
                      className="w-full py-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white text-[10px] font-extrabold uppercase rounded-xl transition-all shadow-md cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {sendingInquiry ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        "Contact Owner"
                      )}
                    </button>
                  )
                ) : (
                  <a
                    href={flat?.listing_url || "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2 bg-white border border-indigo-200 text-indigo-750 text-[10px] font-extrabold uppercase rounded-xl transition-all hover:bg-indigo-50/50 flex items-center justify-center gap-1 text-center"
                  >
                    <LinkIcon className="h-3 w-3" />
                    View Listing
                  </a>
                )}
                {inquiryError && (
                  <span className="text-[8px] text-red-500 text-center font-semibold mt-0.5">{inquiryError}</span>
                )}
              </div>
            )}

            {/* Status indicator list */}
            <div className="grid grid-cols-2 gap-1 text-[8px] pt-1.5 border-t border-slate-150 font-semibold text-center uppercase tracking-wide">
              <div className="flex flex-col items-center">
                <span className="text-[7px] text-slate-400 font-bold">You</span>
                <span className={`mt-0.5 font-bold ${myVote === "liked" ? "text-emerald-600" : myVote === "rejected" ? "text-red-500" : "text-slate-400"
                  }`}>
                  {myVote === "liked" ? "👍 LIKED" : myVote === "rejected" ? "👎 REJECTED" : "⌛ SWIPE CARD"}
                </span>
              </div>

              <div className="flex flex-col items-center border-l border-slate-150">
                <span className="text-[7px] text-slate-400 font-bold truncate max-w-full">
                  {otherName.split(" ")[0]}
                </span>
                <span className={`mt-0.5 font-bold ${otherVote === "liked" ? "text-emerald-600" : otherVote === "rejected" ? "text-red-500" : "text-slate-400"
                  }`}>
                  {otherVote === "liked" ? "👍 LIKED" : otherVote === "rejected" ? "👎 REJECTED" : "⌛ DECIDING"}
                </span>
              </div>
            </div>
          </div>
        </div>
      );
    }

    // ─── UNDECIDED STATE (SWIPEABLE / PENDING SENDER) ───
    return (
      <div className="w-full max-w-[280px] my-3 overflow-hidden rounded-3xl border border-slate-150 bg-white shadow-lg relative flex flex-col mx-auto transition-all">
        {/* Swipe container */}
        <motion.div
          key="swipeable"
          drag={myVote === "liked" ? false : "x"}
          dragConstraints={{ left: 0, right: 0 }}
          style={{ x, rotate, opacity }}
          onDragEnd={(e, info) => {
            if (info.offset.x < -80) {
              setTimeout(() => {
                onVote(msg.id, flat, "rejected");
              }, 60);
            } else if (info.offset.x > 80) {
              setTimeout(() => {
                onVote(msg.id, flat, "liked");
              }, 60);
            }
          }}
          className={`${myVote === "liked" ? "" : "cursor-grab active:cursor-grabbing"} flex-1 flex flex-col`}
        >
          <div className="relative h-32 bg-slate-100 shrink-0">
            <img
              src={flat?.image_url || "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80"}
              alt={flat?.title || ""}
              className="w-full h-full object-cover pointer-events-none"
            />
            {/* Swipe indicator overlays */}
            {myVote !== "liked" && (
              <>
                <motion.div
                  style={{ opacity: likeOpacity }}
                  className="absolute inset-0 bg-emerald-500/20 flex items-center justify-center pointer-events-none"
                >
                  <span className="bg-emerald-500 text-white font-extrabold px-3 py-1.5 rounded-lg text-xs uppercase tracking-wider shadow">LIKE</span>
                </motion.div>
                <motion.div
                  style={{ opacity: rejectOpacity }}
                  className="absolute inset-0 bg-red-500/20 flex items-center justify-center pointer-events-none"
                >
                  <span className="bg-red-500 text-white font-extrabold px-3 py-1.5 rounded-lg text-xs uppercase tracking-wider shadow">REJECT</span>
                </motion.div>
              </>
            )}
          </div>

          <div className="p-3.5 flex-1 flex flex-col justify-between">
            <div>
              <div className="flex justify-between items-start gap-1">
                <h4 className="font-extrabold text-[11px] text-slate-800 line-clamp-1 leading-tight">{flat?.title || ""}</h4>
                <span className="text-[10px] font-black text-indigo-650 shrink-0">{formattedRent}</span>
              </div>
              <p className="text-[9px] text-slate-400 mt-0.5">📍 {flat?.locality || ""}</p>
            </div>

            <div className="flex gap-1 mt-2.5 shrink-0">
              <span className="px-1.5 py-0.5 bg-slate-50 border border-slate-150 rounded text-[8px] text-slate-500 font-semibold">{flat?.bhk || 0} BHK</span>
              <span className="px-1.5 py-0.5 bg-slate-50 border border-slate-150 rounded text-[8px] text-slate-500 font-semibold truncate max-w-[80px]">{flat?.furnishing || ""}</span>
            </div>
          </div>
        </motion.div>

        {/* Vote & Buttons Section */}
        <div className="border-t border-slate-100 p-3 bg-slate-50/50 flex flex-col gap-2 shrink-0">
          {myVote === "liked" ? (
            <div className="py-2 bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-xl text-center text-[9px] font-extrabold font-mono tracking-wide">
              ⌛ AWAITING {otherName.split(" ")[0].toUpperCase()}'S RESPONSE...
            </div>
          ) : (
            <div className="flex justify-center gap-3">
              <button
                onClick={() => onVote(msg.id, flat, "rejected")}
                className={`w-8 h-8 rounded-full flex items-center justify-center shadow border transition-all cursor-pointer bg-white border-slate-200 text-red-500 hover:bg-red-50`}
                title="Reject Flat"
              >
                <X className="h-4 w-4" />
              </button>

              <button
                onClick={() => onVote(msg.id, flat, "liked")}
                className={`w-8 h-8 rounded-full flex items-center justify-center shadow border transition-all cursor-pointer bg-white border-slate-200 text-emerald-500 hover:bg-emerald-50`}
                title="Like Flat"
              >
                <Heart className="h-4 w-4 fill-current" />
              </button>
            </div>
          )}

          {/* Status indicator list */}
          <div className="grid grid-cols-2 gap-1 text-[8px] pt-1.5 border-t border-slate-150 font-semibold text-center uppercase tracking-wide">
            <div className="flex flex-col items-center">
              <span className="text-[7px] text-slate-400 font-bold">You</span>
              <span className={`mt-0.5 font-bold ${myVote === "liked" ? "text-emerald-600" : "text-slate-400"}`}>
                {myVote === "liked" ? "👍 LIKED" : "⌛ SWIPE CARD"}
              </span>
            </div>

            <div className="flex flex-col items-center border-l border-slate-150">
              <span className="text-[7px] text-slate-400 font-bold truncate max-w-full">
                {otherName.split(" ")[0]}
              </span>
              <span className={`mt-0.5 font-bold ${otherVote === "liked" ? "text-emerald-600" : otherVote === "rejected" ? "text-red-500" : "text-slate-400"
                }`}>
                {otherVote === "liked" ? "👍 LIKED" : otherVote === "rejected" ? "👎 REJECTED" : "⌛ DECIDING"}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  } catch (err) {
    console.error("SharedFlatCard render error:", err);
    return (
      <div className="p-4 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl font-mono mx-auto max-w-[280px]">
        <strong>Card Error:</strong> {err.message}
      </div>
    );
  }
}


export default function ChatRoom({ currentSeekerId, chat, onBack }) {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const chatEndRef = useRef(null);

  const [accepted, setAccepted] = useState(chat.accepted);
  const [otherUser, setOtherUser] = useState(chat.other_user);

  const handleSharedFlatVote = async (messageId, flat, voteType) => {
    const updatedFeedback = {
      ...(flat.feedback || {}),
      [currentSeekerId]: voteType
    };
    const updatedFlat = {
      ...flat,
      feedback: updatedFeedback
    };
    const newText = `[SHARED_FLAT:${JSON.stringify(updatedFlat)}]`;

    try {
      setMessages(prev => prev.map(m => String(m.id) === String(messageId) ? { ...m, text: newText } : m));
      await updateChatMessage(messageId, newText);
    } catch (err) {
      console.error("Failed to save swipe feedback:", err);
    }
  };

  const fetchMessages = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const data = await getChatMessages(chat.id);
      setMessages(data || []);
    } catch (err) {
      console.error("Failed to load chat messages:", err);
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  const fetchChatDetails = async () => {
    try {
      const details = await getChatDetails(chat.id);
      const data = details.data || details;
      if (data) {
        setAccepted(data.accepted);
        setOtherUser(data.other_user);
      }
    } catch (err) {
      console.error("Failed to load chat details:", err);
    }
  };

  useEffect(() => {
    fetchMessages(true);
    fetchChatDetails();

    // Poll for new messages & details every 3 seconds
    const interval = setInterval(() => {
      fetchMessages(false);
      fetchChatDetails();
    }, 3000);
    return () => clearInterval(interval);
  }, [chat.id]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() || sending) return;

    setSending(true);
    try {
      await sendGroupMessage(chat.id, text);
      setText("");
      fetchMessages(false);
    } catch (err) {
      console.error("Failed to send message:", err);
    } finally {
      setSending(false);
    }
  };

  const handleDeleteClick = () => {
    setShowDeleteConfirm(true);
  };

  const confirmDeleteChat = async () => {
    setDeleting(true);
    try {
      await deleteChat(chat.id);
      setShowDeleteConfirm(false);
      if (onBack) onBack();
    } catch (err) {
      console.error("Failed to delete chat:", err);
      alert("Failed to delete chat. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const otherName = String(otherUser?.name || "Co-Seeker");
  const otherPhone = String(otherUser?.phone || "••••••••••");
  const otherEmail = String(otherUser?.email || "••••@••••.•••");

  return (
    <div className="clean-panel bg-white border border-slate-100 rounded-2xl shadow-sm flex flex-col h-[600px] overflow-hidden">
      {/* Header Info Panel */}
      <div className="p-4 border-b border-slate-100 bg-indigo-50/20 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-1.5 hover:bg-slate-200/50 rounded-lg text-slate-500 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center font-bold text-white shadow-sm shrink-0">
            <User className="h-4.5 w-4.5" />
          </div>
          <div>
            <h3 className="font-bold text-slate-800 text-sm leading-tight">{otherName}</h3>
            {accepted ? (
              <span className="text-[9px] text-emerald-700 bg-emerald-50 border border-emerald-200 font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md mt-1.5 inline-block">
                ✅ Connected
              </span>
            ) : (
              <span className="text-[9px] text-amber-700 bg-amber-50 border border-amber-200 font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded-md mt-1.5 inline-block animate-pulse">
                ⌛ Awaiting Owner's Response...
              </span>
            )}
          </div>
        </div>

        {/* Contact Info (Revealed post consent) & Delete Chat button */}
        <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-500">
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-150 px-2.5 py-1 rounded-lg">
            <Phone className="h-3 w-3 text-slate-400" />
            <span>
              {accepted ? otherPhone : "•••••••••• [Awaiting Acceptance]"}
            </span>
          </div>
          <div className="flex items-center gap-1 bg-slate-50 border border-slate-150 px-2.5 py-1 rounded-lg">
            <Mail className="h-3 w-3 text-slate-400" />
            <span>
              {accepted ? otherEmail : "••••@••••.••• [Awaiting Acceptance]"}
            </span>
          </div>
          <button
            onClick={handleDeleteClick}
            disabled={deleting}
            className="p-2 hover:bg-red-50 text-red-650 hover:text-red-700 rounded-xl transition-all flex items-center gap-1.5 text-xs font-bold font-mono border border-transparent hover:border-red-200 cursor-pointer disabled:opacity-50 shrink-0"
            title="Delete Chat & Disconnect"
          >
            {deleting ? (
              <Loader2 className="h-4.5 w-4.5 animate-spin" />
            ) : (
              <Trash2 className="h-4.5 w-4.5" />
            )}
            <span className="hidden sm:inline">Delete Chat</span>
          </button>
        </div>
      </div>

      {/* Messages Log area */}
      <div className="flex-1 p-6 overflow-y-auto space-y-4 bg-slate-50/30">
        {loading ? (
          <div className="flex flex-col justify-center items-center h-full text-slate-400 font-mono text-xs">
            <Loader2 className="h-6 w-6 animate-spin text-indigo-500 mb-2" />
            LOADING_CONNECTION_STREAM...
          </div>
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((msg) => {
              const isMe = msg.sender_id === currentSeekerId;
              const isAgent = msg.sender_id === "agent";

              if (isAgent) {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex justify-center my-3"
                  >
                    <div className="max-w-[90%] bg-amber-50/70 border border-amber-200/50 rounded-2xl px-5 py-4 text-xs leading-relaxed text-amber-900 shadow-sm flex items-start gap-2.5">
                      <Sparkles className="h-4.5 w-4.5 text-amber-600 shrink-0 mt-0.5 animate-pulse" />
                      <div>
                        <span className="font-bold text-[10px] uppercase tracking-wider text-amber-800 font-mono block mb-1">NestMatch Concierge Agent</span>
                        {msg.text}
                      </div>
                    </div>
                  </motion.div>
                );
              }

              const msgText = msg.text || "";
              const isSharedFlat = typeof msgText === "string" && msgText.startsWith("[SHARED_FLAT:");
              let flat = null;
              if (isSharedFlat) {
                try {
                  flat = JSON.parse(msgText.slice(13, -1));
                } catch (e) {
                  console.error("Failed to parse flat card:", e);
                }
              }

              if (flat) {
                return (
                  <motion.div
                    key={msg.id}
                    initial={{ opacity: 0, y: 15 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="flex justify-center my-4 w-full"
                  >
                    <SharedFlatCard
                      msg={msg}
                      flat={flat}
                      currentSeekerId={currentSeekerId}
                      otherUser={otherUser}
                      onVote={handleSharedFlatVote}
                    />
                  </motion.div>
                );
              }

              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${isMe ? "justify-end" : "justify-start"}`}
                >
                  <div className={`max-w-[75%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${isMe
                      ? "bg-indigo-600 text-white font-medium rounded-tr-none shadow-sm"
                      : "bg-white border border-slate-200/70 text-slate-700 rounded-tl-none shadow-sm"
                    }`}>
                    {!isMe && (
                      <span className="font-bold text-[9px] uppercase tracking-wider text-slate-400 block mb-1 font-mono">
                        {otherName.split(" ")[0]}
                      </span>
                    )}
                    <p>{msg.text}</p>
                    <span className={`text-[9px] font-mono block mt-1 text-right ${isMe ? "text-indigo-200" : "text-slate-400"}`}>
                      {new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Input Message panel */}
      {accepted ? (
        <form onSubmit={handleSend} className="p-4 border-t border-slate-100 bg-white flex gap-2">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={`Message ${otherName}...`}
            className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs outline-none focus:bg-white focus:border-indigo-500 transition-all font-mono"
          />
          <button
            type="submit"
            disabled={!text.trim() || sending}
            className="bg-indigo-600 hover:bg-indigo-750 text-white px-4 py-2.5 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            <span>Send</span>
          </button>
        </form>
      ) : (
        <div className="p-4 border-t border-slate-100 bg-slate-50/50 text-center">
          <p className="text-xs text-slate-500 font-mono font-medium tracking-tight flex items-center justify-center gap-1.5 py-1">
            🔒 You can send more messages once the owner accepts your connection request.
          </p>
        </div>
      )}

      {/* Custom Confirmation Popup Modal */}
      <AnimatePresence>
        {showDeleteConfirm && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-100 rounded-3xl p-6 max-w-sm w-full shadow-2xl space-y-4"
            >
              <div className="w-12 h-12 bg-red-50 text-red-650 rounded-full flex items-center justify-center mx-auto text-lg">
                ⚠️
              </div>
              <div className="text-center space-y-2">
                <h3 className="font-extrabold text-slate-800 text-sm tracking-wider uppercase font-mono">Delete Conversation?</h3>
                <p className="text-xs text-slate-505 font-light leading-relaxed">
                  Are you sure you want to delete this chat with <strong>{otherName}</strong>? This will permanently clear your messages and reset your mutual connection status.
                </p>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDeleteConfirm(false)}
                  className="flex-1 py-2.5 bg-slate-50 border border-slate-200 text-slate-700 font-bold text-[10px] uppercase tracking-wider rounded-xl transition-all hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteChat}
                  disabled={deleting}
                  className="flex-1 py-2.5 bg-red-600 text-white font-bold text-[10px] uppercase tracking-wider rounded-xl transition-all hover:bg-red-750 disabled:opacity-50 cursor-pointer flex items-center justify-center gap-1"
                >
                  {deleting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    "Delete"
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
