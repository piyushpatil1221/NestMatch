import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Sparkles } from "lucide-react";

export default function TutorialTour({ active, currentSeekerId, onComplete }) {
  const [step, setStep] = useState(0);
  const [coords, setCoords] = useState(null);

  const steps = [
    {
      targetId: "welcome-hero",
      title: "Welcome to NestMatch! 🏠",
      desc: "NestMatch is your AI-powered companion for co-living. Let's take a quick 30-second tour of your workspace!",
      align: "center"
    },
    {
      targetId: "nav-tour-search",
      title: "Find Rentals & Flats 🔍",
      desc: "Click here to search and explore live flats in Mumbai. Use Gemini AI filters to find listings and check compatibility details.",
      align: "left"
    },
    {
      targetId: "nav-tour-match",
      title: "Find Flatmates & Roommates 🤝",
      desc: "Click here to match with co-seekers. Browse roommate candidates sorted automatically by mutual lifestyle tags.",
      align: "left"
    },
    {
      targetId: "nav-tour-dashboard",
      title: "Your Dashboard & Listings 📊",
      desc: "Check your saved bookmarked properties, direct listings, and manage flats you list on the platform.",
      align: "left"
    },
    {
      targetId: "nav-tour-chats",
      title: "Connections & Chat 💬",
      desc: "All your active conversations, shared property swipes, and double-consent owner contact disclosures are managed here.",
      align: "left"
    }
  ];

  useEffect(() => {
    if (!active) return;
    
    const updatePosition = () => {
      const activeStep = steps[step];
      if (activeStep.align === "center") {
        setCoords(null);
        return;
      }
      
      const el = document.getElementById(activeStep.targetId);
      if (el) {
        el.scrollIntoView({ block: "center", behavior: "smooth" });
        
        setTimeout(() => {
          const rect = el.getBoundingClientRect();
          setCoords({
            top: rect.top + window.scrollY,
            left: rect.left + window.scrollX,
            width: rect.width,
            height: rect.height
          });
        }, 150);
      } else {
        setCoords(null);
      }
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    const timer = setTimeout(updatePosition, 300);

    return () => {
      window.removeEventListener("resize", updatePosition);
      clearTimeout(timer);
    };
  }, [step, active]);

  if (!active) return null;

  const currentStep = steps[step];

  const handleNext = () => {
    if (step < steps.length - 1) {
      setStep(step + 1);
    } else {
      onComplete();
    }
  };

  return (
    <div className="fixed inset-0 z-[9999] pointer-events-auto bg-slate-950/60 backdrop-blur-[2px] transition-all">
      {/* Spotlight highlight */}
      {coords && (
        <div 
          className="absolute border-2 border-indigo-500 rounded-xl transition-all duration-350 pointer-events-none shadow-[0_0_0_9999px_rgba(15,23,42,0.75)]"
          style={{
            top: coords.top - 6,
            left: coords.left - 6,
            width: coords.width + 12,
            height: coords.height + 12,
          }}
        />
      )}

      {/* Floating Info Box */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step}
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: -15 }}
          transition={{ duration: 0.25 }}
          className={`absolute bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl p-6 shadow-2xl w-80 sm:w-96 ${
            !coords 
              ? "left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" 
              : ""
          }`}
          style={coords ? {
            top: Math.max(20, Math.min(window.innerHeight - 240, coords.top + coords.height/2 - 110)),
            left: Math.max(20, coords.left - (window.innerWidth > 640 ? 410 : 340)),
          } : {}}
        >
          {/* Decorative Arrow */}
          {coords && (
            <div 
              className="absolute right-[-8px] w-4 h-4 bg-white dark:bg-slate-900 border-r border-t border-slate-200 dark:border-slate-800 rotate-45 hidden md:block"
              style={{
                top: "102px"
              }}
            />
          )}

          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-bold uppercase tracking-wider font-mono flex items-center gap-1">
                <Sparkles className="h-3 w-3 text-indigo-500 animate-pulse" />
                Tour Step {step + 1} of {steps.length}
              </span>
              <button 
                onClick={onComplete}
                className="text-[10px] text-slate-400 hover:text-rose-500 dark:text-slate-500 dark:hover:text-rose-400 cursor-pointer font-bold uppercase transition-colors"
              >
                Skip Tour
              </button>
            </div>

            <div className="space-y-2">
              <h3 className="text-sm font-extrabold text-slate-800 dark:text-slate-100 tracking-tight">
                {currentStep.title}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-light leading-relaxed">
                {currentStep.desc}
              </p>
            </div>

            <div className="flex justify-between items-center pt-3.5 border-t border-slate-100 dark:border-slate-800">
              {step > 0 ? (
                <button
                  onClick={() => setStep(step - 1)}
                  className="px-3.5 py-2 border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800 font-bold text-[10px] tracking-wider uppercase rounded-xl transition-colors cursor-pointer"
                >
                  Back
                </button>
              ) : (
                <div />
              )}
              <button 
                onClick={handleNext}
                className="flex items-center gap-1.5 px-4.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-[10px] tracking-wider uppercase rounded-xl transition-all cursor-pointer shadow-sm active:scale-95"
              >
                <span>{step === steps.length - 1 ? "Finish Tour" : "Next Step"}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
