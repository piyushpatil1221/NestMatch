import { useState, useEffect } from "react";
import { sendConsent, revealProfile } from "../api";
import { CheckCircle2, User, Lock, Sparkles, Coins, Home, Calendar, Users, MapPin, MessageSquare, Check } from "lucide-react";
import { motion } from "framer-motion";

export default function MatchCard({ match, index, currentSeekerId, onUpdateTrigger, onStartChat }) {
  const { profile, compatibility: compat } = match;

  // Generate a premium gradient class based on the numeric part of the ID
  const idNum = parseInt(profile.id.replace(/\D/g, "")) || index;
  const gradients = [
    "from-pink-500 to-rose-500",
    "from-purple-600 to-indigo-600",
    "from-blue-500 to-cyan-500",
    "from-teal-500 to-emerald-500",
    "from-amber-500 to-orange-500",
    "from-indigo-500 to-violet-500",
  ];
  const gradientClass = gradients[idNum % gradients.length];

  const [consentStatus, setConsentStatus] = useState(() => {
    if (match.consent_sent && match.consent_received) return "mutual_consent";
    if (match.consent_sent) return "pending";
    return null;
  });
  const [revealedData, setRevealedData] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (match.consent_sent && match.consent_received) {
      revealProfile(currentSeekerId, profile.id)
        .then((revealed) => {
          if (revealed.status === "revealed") {
            setRevealedData(revealed);
          }
        })
        .catch((err) => console.error("Reveal error:", err));
    }
  }, [match.consent_sent, match.consent_received, currentSeekerId, profile.id]);

  const handleConnect = async () => {
    setLoading(true);
    try {
      const result = await sendConsent(currentSeekerId, profile.id);
      setConsentStatus(result.status);

      if (result.status === "mutual_consent") {
        const revealed = await revealProfile(currentSeekerId, profile.id);
        if (revealed.status === "revealed") {
          setRevealedData(revealed);
        }
        if (onUpdateTrigger) onUpdateTrigger();
      }
    } catch {
      setConsentStatus("error");
    } finally {
      setLoading(false);
    }
  };

  const tagLabel = (tag) => {
    return tag.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
  };

  return (
    <div className="clean-panel p-6 mb-6 hover:shadow-md transition-all duration-300">

      {/* Header Profile with round gradient avatar */}
      <div className="flex justify-between items-center mb-5 pb-4 border-b border-slate-100">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-full bg-gradient-to-tr ${gradientClass} flex items-center justify-center font-bold text-white shadow-sm shrink-0`}>
            <User className="h-5 w-5" />
          </div>
          <div>
            <h4 className="font-bold text-slate-800">{profile.name}</h4>
            <span className="text-[10px] text-slate-400 font-mono block mt-0.5">&gt;_ Redacted ID: {profile.id}</span>
          </div>
        </div>

        <span className="px-3.5 py-1.5 text-xs font-bold bg-indigo-50 border border-indigo-100 text-indigo-700 rounded-full flex items-center gap-1.5 shadow-sm">
          <Sparkles className="h-3.5 w-3.5 animate-pulse text-indigo-500" />
          Compat: {compat.score}/{compat.max_score} ({compat.percentage}%)
        </span>
      </div>

      {/* Attributes Flex layout - No truncation, spacious & beautiful */}
      <div className="flex flex-wrap gap-2.5 mb-6 text-xs">
        {[
          { icon: <Coins className="h-4 w-4 text-emerald-500" />, label: "Budget", val: profile.budget_band },
          { icon: <Home className="h-4 w-4 text-indigo-500" />, label: "BHK", val: `${profile.bhk} BHK` },
          { icon: <Calendar className="h-4 w-4 text-amber-500" />, label: "Timeline", val: profile.move_in_month || "Anytime" },
          { icon: <Users className="h-4 w-4 text-sky-500" />, label: "Roommate Pref", val: profile.roommate_preference || "Any" },
        ].map((item, idx) => (
          <div key={idx} className="flex items-center gap-2 px-3 py-2 bg-slate-50 border border-slate-100 rounded-xl">
            {item.icon}
            <div>
              <span className="text-[9px] text-slate-400 block uppercase font-semibold leading-none mb-0.5">{item.label}</span>
              <span className="font-bold text-slate-700">{item.val}</span>
            </div>
          </div>
        ))}
        {profile.preferred_localities && profile.preferred_localities.length > 0 && (
          <div className="flex items-start gap-2 px-3 py-2 bg-slate-50 border border-slate-100 rounded-xl w-full md:w-auto md:flex-1">
            <MapPin className="h-4 w-4 text-rose-500 mt-0.5 shrink-0" />
            <div>
              <span className="text-[9px] text-slate-400 block uppercase font-semibold leading-none mb-0.5">Preferred Areas</span>
              <span className="font-bold text-slate-700 leading-normal">
                {profile.preferred_localities.join(", ")}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Preference Bio */}
      {profile.bio && (
        <div className="mb-4">
          <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Introduction:</h5>
          <p className="text-xs text-slate-600 leading-relaxed font-light p-4 bg-slate-50 rounded-xl border border-slate-100 italic">
            &ldquo;{profile.bio}&rdquo;
          </p>
        </div>
      )}

      {/* Habit matching tags */}
      <div className="mb-6">
        <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Habit Tags:</h5>
        <div className="flex flex-wrap gap-1.5">
          {(profile.lifestyle_tags || []).map((t) => {
            const isShared = (compat.shared_lifestyle_tags || []).includes(t);
            return (
              <span
                key={t}
                className={`text-[10px] font-semibold px-2.5 py-1 rounded-full border transition-all ${isShared
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-slate-50 border-slate-200 text-slate-400 font-light"
                  }`}
              >
                {isShared ? "✓ " : ""}{tagLabel(t)}
              </span>
            );
          })}
        </div>
      </div>

      {/* Compatibility reasons details */}
      <div className="mb-6 p-4 bg-slate-50 border border-slate-100 rounded-xl">
        <h5 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2.5">Match Reasons:</h5>
        <div className="space-y-1.5 text-xs text-slate-600 font-light">
          {(compat.reasons || []).map((reason, i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="text-indigo-600 font-bold text-sm">•</span>
              <span>{reason}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Double consent actions */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 pt-4 mt-2">
        {consentStatus === "mutual_consent" || !!revealedData ? (
          <button
            onClick={() => {
              if (onStartChat) {
                const u1 = currentSeekerId;
                const u2 = profile.id;
                const sortedIds = [u1, u2].sort();
                const chatId = `chat_${sortedIds[0]}_${sortedIds[1]}`;
                onStartChat({
                  id: chatId,
                  other_user: {
                    id: profile.id,
                    name: profile.name,
                    email: revealedData?.email || "",
                    phone: revealedData?.phone || ""
                  }
                });
              }
            }}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl tracking-wider uppercase transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquare className="h-4 w-4" />
            <span>Chat Now</span>
          </button>
        ) : match.consent_received && !match.consent_sent && consentStatus !== "pending" ? (
          <button
            onClick={handleConnect}
            disabled={loading}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl tracking-wider uppercase transition-colors shadow-sm flex items-center gap-1.5 cursor-pointer"
          >
            {loading ? "Accepting..." : (
              <>
                <Check className="h-4 w-4" />
                <span>Accept Request</span>
              </>
            )}
          </button>
        ) : (
          <button
            onClick={handleConnect}
            disabled={loading || consentStatus === "pending"}
            className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-100 disabled:text-slate-400 text-white font-bold text-xs rounded-xl tracking-wider uppercase transition-colors shadow-sm cursor-pointer"
          >
            {loading ? "Sending..." : consentStatus === "pending" ? "Request Sent" : "🤝 Request Connection"}
          </button>
        )}

        <div className="flex items-center gap-2">
          {consentStatus === "pending" && (
            <span className="flex items-center gap-1.5 text-xs text-amber-600 font-medium">
              <Lock className="h-3.5 w-3.5" />
              Waiting for mutual approval
            </span>
          )}
          {match.consent_received && !match.consent_sent && consentStatus !== "pending" && (
            <span className="text-xs text-indigo-650 font-medium animate-pulse">
              wants to connect with you!
            </span>
          )}
        </div>
      </div>

      {/* Contact revealed block */}
      {revealedData && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="mt-4 p-4 bg-emerald-50 border border-emerald-200 rounded-xl"
        >
          <div className="text-[10px] font-bold text-emerald-600 uppercase mb-2 flex items-center gap-1">
            <CheckCircle2 className="h-4 w-4 animate-bounce" />
            Contact Info Decrypted (Double Opt-In Mutual Match)
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-1 text-xs text-slate-700 font-medium">
            <div>Name: <strong>{revealedData.name}</strong></div>
            <div>Email: <a href={`mailto:${revealedData.email}`} className="text-indigo-600 hover:underline">{revealedData.email}</a></div>
            <div>Phone: <a href={`tel:${revealedData.phone}`} className="text-indigo-600 hover:underline">{revealedData.phone}</a></div>
          </div>
        </motion.div>
      )}

    </div>
  );
}
