import { motion } from "framer-motion";
import { Search, Users, Zap, ArrowRight } from "lucide-react";

export default function Hero({ onSearchClick, onMatchClick }) {
  return (
    <div className="relative overflow-hidden">
      {/* Hero Card */}
      <motion.div
        id="welcome-hero"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
        className="hero-card"
      >
        {/* Floating decorative blobs */}
        <div className="absolute -top-20 -right-20 w-48 h-48 bg-gradient-to-br from-indigo-400/20 to-violet-400/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-16 -left-16 w-40 h-40 bg-gradient-to-br from-emerald-400/15 to-teal-400/15 rounded-full blur-3xl pointer-events-none" />

        <div className="relative z-10">
          {/* Badge */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.2 }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-indigo-500/10 to-violet-500/10 border border-indigo-200/60 rounded-full text-indigo-600 text-[10px] font-bold uppercase tracking-wider mb-5"
          >
            <Zap className="h-3 w-3" />
            AI-Powered Flat Discovery
          </motion.div>

          {/* Title */}
          <motion.h1
            className="text-3xl sm:text-4xl font-extrabold tracking-tight mb-3 leading-[1.15]"
            initial={{ opacity: 0, y: -15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.15 }}
          >
            <span className="text-slate-900">Find Your </span>
            <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 bg-clip-text text-transparent">Perfect Home</span>
          </motion.h1>

          {/* Subtitle */}
          <motion.p
            className="text-sm text-slate-500 max-w-lg font-light leading-relaxed mb-7"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3, duration: 0.5 }}
          >
            Discover live rentals across Mumbai powered by Google Gemini, and find compatible roommates with privacy-first matching.
          </motion.p>

          {/* CTA Buttons */}
          <motion.div
            className="flex flex-wrap gap-3"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
          >
            <button
              onClick={onSearchClick}
              className="group flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold text-xs tracking-wider uppercase rounded-xl transition-all shadow-lg shadow-indigo-200/50 active:scale-95 cursor-pointer"
            >
              <Search className="h-3.5 w-3.5" />
              Search Flats
              <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
            </button>
            <button
              onClick={onMatchClick}
              className="flex items-center gap-2 px-5 py-2.5 bg-white hover:bg-indigo-50/80 text-indigo-700 font-bold text-xs tracking-wider uppercase border border-indigo-200/80 rounded-xl transition-all active:scale-95 cursor-pointer"
            >
              <Users className="h-3.5 w-3.5" />
              Find Roommates
            </button>
          </motion.div>
        </div>
      </motion.div>

      {/* How it works Row */}
      <motion.div 
        className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-5"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.5 }}
      >
        {[
          { 
            step: "1. Specify Search", 
            title: "Concierge Audit", 
            desc: "Input filters or text queries for real-time AI audited property recommendations.", 
            bg: "bg-indigo-50/40 dark:bg-indigo-950/20", 
            border: "border-indigo-100/60 dark:border-indigo-900/40",
            iconColor: "text-indigo-600 dark:text-indigo-400"
          },
          { 
            step: "2. Compare Seekers", 
            title: "Check Compatibility", 
            desc: "View seeker matches sorted automatically by mutual lifestyle tag and config scores.", 
            bg: "bg-pink-50/40 dark:bg-pink-950/20", 
            border: "border-pink-100/60 dark:border-pink-900/40",
            iconColor: "text-pink-650 dark:text-pink-400"
          },
          { 
            step: "3. Opt-in & Connect", 
            title: "Double Consent Chat", 
            desc: "Agree to connect to securely unlock contact details and text roommate direct.", 
            bg: "bg-emerald-50/40 dark:bg-emerald-950/20", 
            border: "border-emerald-100/60 dark:border-emerald-900/40",
            iconColor: "text-emerald-600 dark:text-emerald-400"
          },
        ].map((s, i) => (
          <div key={i} className={`${s.bg} border ${s.border} rounded-2xl p-4 flex flex-col justify-between`}>
            <div>
              <span className={`text-[9px] uppercase tracking-wider font-bold ${s.iconColor}`}>{s.step}</span>
              <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200 mt-1 mb-1.5">{s.title}</h4>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 font-light leading-relaxed">{s.desc}</p>
            </div>
          </div>
        ))}
      </motion.div>
    </div>
  );
}
