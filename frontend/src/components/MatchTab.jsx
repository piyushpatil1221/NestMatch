import { useState, useEffect, useRef } from "react";
import { getProfile, updateProfile, findMatches, getIncomingRequests, sendConsent } from "../api";
import MatchCard from "./MatchCard";
import { Sparkles, Send, Loader2, RefreshCw, Sliders, Check, User, MapPin, IndianRupee, Home, Calendar, Users, UserCheck } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const LOCALITY_OPTIONS = [
  "Andheri West", "Andheri East", "Bandra East", "Powai", "Goregaon East",
  "Malad West", "Kandivali West", "Borivali East", "Thane West", "Vashi",
  "Lower Parel", "Dadar West", "Chembur", "Worli", "Juhu"
];

export default function MatchTab({ currentSeekerId, onUpdateTrigger, onStartChat }) {
  const [profile, setFormProfile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [matching, setMatching] = useState(false);
  const [matches, setMatches] = useState([]);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [acceptingId, setAcceptingId] = useState(null);
  const [error, setError] = useState(null);
  const [sessionId] = useState(() => crypto.randomUUID());

  // Chat wizard flow state: 'locality' | 'budget' | 'bhk' | 'roommate' | 'move_in' | 'complete'
  const [chatStep, setChatStep] = useState("locality");
  const [chatHistory, setChatHistory] = useState([]);
  const [tempLocalities, setTempLocalities] = useState([]);
  const [tempBudgetMax, setTempBudgetMax] = useState(25000);
  const [tempBHK, setTempBHK] = useState(2);
  const [tempRoommate, setTempRoommate] = useState("any");
  const [tempMoveIn, setTempMoveIn] = useState("");

  const chatEndRef = useRef(null);

  // Sync states to/from localStorage
  useEffect(() => {
    if (!currentSeekerId) return;
    const savedStep = localStorage.getItem(`${currentSeekerId}_chatStep`);
    const savedHistory = localStorage.getItem(`${currentSeekerId}_chatHistory`);
    if (savedStep) setChatStep(savedStep);
    if (savedHistory) {
      try {
        setChatHistory(JSON.parse(savedHistory));
      } catch {
        setChatHistory([]);
      }
    }
  }, [currentSeekerId]);

  useEffect(() => {
    if (!currentSeekerId || !chatStep) return;
    localStorage.setItem(`${currentSeekerId}_chatStep`, chatStep);
  }, [chatStep, currentSeekerId]);

  useEffect(() => {
    if (!currentSeekerId) return;
    localStorage.setItem(`${currentSeekerId}_chatHistory`, JSON.stringify(chatHistory));
  }, [chatHistory, currentSeekerId]);

  // Load user profile and initial matches on mount
  useEffect(() => {
    loadUserProfile();
    fetchRequests();
  }, [currentSeekerId]);

  useEffect(() => {
    if (!currentSeekerId) return;
    const interval = setInterval(fetchRequests, 6000);
    return () => clearInterval(interval);
  }, [currentSeekerId]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory, chatStep]);

  const fetchRequests = async () => {
    if (!currentSeekerId) return;
    try {
      const data = await getIncomingRequests();
      setIncomingRequests(data || []);
    } catch (err) {
      console.error("Failed to fetch incoming requests:", err);
    }
  };

  const handleAcceptRequest = async (targetId) => {
    setAcceptingId(targetId);
    try {
      await sendConsent(currentSeekerId, targetId);
      await fetchRequests();
      if (profile?.id) {
        fetchRoommateMatches(profile.id);
      }
      if (onUpdateTrigger) onUpdateTrigger();
    } catch (err) {
      console.error("Failed to accept request:", err);
    } finally {
      setAcceptingId(null);
    }
  };

  const loadUserProfile = async () => {
    if (!currentSeekerId) return;
    setLoading(true);
    try {
      const data = await getProfile();
      setFormProfile(data);

      // Seed temp variables from profile
      setTempLocalities(data.preferred_localities || []);
      setTempBudgetMax(data.budget_max || 25000);
      setTempBHK(data.bhk || 2);
      setTempRoommate(data.roommate_preference || "any");
      setTempMoveIn(data.move_in_month || "");

      const savedHistory = localStorage.getItem(`${currentSeekerId}_chatHistory`);
      const savedStep = localStorage.getItem(`${currentSeekerId}_chatStep`);

      // If user already has preferences set, check if we should jump straight to complete
      if (data.preferred_localities && data.preferred_localities.length > 0 && data.budget_max > 0) {
        if (!savedHistory || savedHistory === "[]" || savedHistory === "") {
          setChatStep("complete");
          setChatHistory([{ sender: "agent", text: "Preferences loaded from your profile!" }]);
        } else {
          if (savedStep) setChatStep(savedStep);
          if (savedHistory) setChatHistory(JSON.parse(savedHistory));
        }
        fetchRoommateMatches(data.id);
      } else {
        // Only initialize if there is no saved history
        if (!savedHistory || savedHistory === "[]" || savedHistory === "") {
          setChatStep("locality");
          setChatHistory([
            {
              sender: "agent",
              text: `Hi ${data.name}! Let's find your compatible flatmates. First, which areas in Mumbai do you prefer to live in?`
            }
          ]);
        } else {
          if (savedStep) setChatStep(savedStep);
          if (savedHistory) setChatHistory(JSON.parse(savedHistory));
          if (savedStep === "complete") {
            fetchRoommateMatches(data.id);
          }
        }
      }
    } catch (err) {
      setError("Failed to fetch profile details.");
    } finally {
      setLoading(false);
    }
  };

  const fetchRoommateMatches = async (seekerId) => {
    setMatching(true);
    try {
      const data = await findMatches(seekerId, undefined, sessionId);
      setMatches(data.matches || []);
    } catch (err) {
      console.error("Matching error", err);
    } finally {
      setMatching(false);
    }
  };

  // Conversational state triggers
  const handleConfirmLocalities = async () => {
    if (tempLocalities.length === 0) return;

    // Update DB
    await updateProfile({ preferred_localities: tempLocalities });

    setChatHistory(prev => [
      ...prev,
      { sender: "user", text: `I prefer: ${tempLocalities.join(", ")}` },
      { sender: "agent", text: "Great choices! Now, what is the maximum monthly budget you can afford for rent (in INR)?" }
    ]);
    setChatStep("budget");
  };

  const handleConfirmBudget = async () => {
    // Update DB
    await updateProfile({ budget_min: 0, budget_max: tempBudgetMax });

    setChatHistory(prev => [
      ...prev,
      { sender: "user", text: `My budget is up to ₹${tempBudgetMax.toLocaleString()}/month` },
      { sender: "agent", text: "Got it. How many bedrooms (BHK) do you prefer in a flat?" }
    ]);
    setChatStep("bhk");
  };

  const handleConfirmBHK = async () => {
    await updateProfile({ bhk: tempBHK });

    setChatHistory(prev => [
      ...prev,
      { sender: "user", text: `I prefer a ${tempBHK} BHK flat` },
      { sender: "agent", text: "Perfect. Do you have a roommate gender preference?" }
    ]);
    setChatStep("roommate");
  };

  const handleConfirmRoommate = async () => {
    await updateProfile({ roommate_preference: tempRoommate });

    setChatHistory(prev => [
      ...prev,
      { sender: "user", text: `I prefer: ${tempRoommate === "any" ? "Any gender" : tempRoommate}` },
      { sender: "agent", text: "Lastly, when do you plan to move in?" }
    ]);
    setChatStep("move_in");
  };

  const handleConfirmMoveIn = async () => {
    await updateProfile({ move_in_month: tempMoveIn });

    setChatHistory(prev => [
      ...prev,
      { sender: "user", text: tempMoveIn ? `Moving in: ${tempMoveIn}` : "No specific date yet" },
      { sender: "agent", text: "All preferences recorded! Computing roommate matches matching your lifestyle tags, localities, and budget..." }
    ]);
    setChatStep("complete");

    // Refresh local profile
    const freshProfile = await getProfile();
    setFormProfile(freshProfile);

    // Fetch final matches
    fetchRoommateMatches(freshProfile.id);
    if (onUpdateTrigger) onUpdateTrigger();
  };

  const handleDirectUpdate = async (field, value) => {
    const updates = { [field]: value };
    await updateProfile(updates);

    // Refresh profile details & matches
    const freshProfile = await getProfile();
    setFormProfile(freshProfile);
    fetchRoommateMatches(freshProfile.id);
    if (onUpdateTrigger) onUpdateTrigger();
  };

  const toggleLocalitySelection = (loc) => {
    setTempLocalities(prev =>
      prev.includes(loc) ? prev.filter(l => l !== loc) : [...prev, loc]
    );
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20 font-mono text-xs text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin mr-2 text-indigo-650" />
        ESTABLISHING_CONCIERGE_LINK...
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

      {/* Left Column: Conversational Chat & Settings Panel */}
      <div className="lg:col-span-7 space-y-6">

        {/* Chat Interface Console */}
        <div className="clean-panel bg-white border border-slate-100 rounded-2xl shadow-sm flex flex-col h-[520px] overflow-hidden">

          {/* Header */}
          <div className="p-4 border-b border-slate-100 flex items-center justify-between bg-indigo-50/20">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4.5 w-4.5 text-indigo-600" />
              <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider font-mono">Roommate Match Concierge</span>
            </div>
            {chatStep === "complete" && (
              <button
                onClick={() => {
                  localStorage.removeItem(`${currentSeekerId}_chatStep`);
                  localStorage.removeItem(`${currentSeekerId}_chatHistory`);
                  setChatHistory([
                    { sender: "agent", text: "Let's reset your preferences. Which areas in Mumbai do you prefer?" }
                  ]);
                  setChatStep("locality");
                  setTempLocalities([]);
                }}
                className="text-[10px] font-bold text-indigo-600 hover:text-indigo-800 flex items-center gap-1 font-mono transition-all"
              >
                <RefreshCw className="h-3 w-3" /> RESET_WIZARD
              </button>
            )}
          </div>

          {/* Message Log area */}
          <div className="flex-1 p-6 overflow-y-auto space-y-4 min-h-0">
            <AnimatePresence initial={false}>
              {chatHistory.map((msg, idx) => (
                <motion.div
                  key={idx}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed ${msg.sender === "user"
                      ? "bg-indigo-600 text-white font-medium rounded-tr-none shadow-sm"
                      : "bg-slate-50 border border-slate-200/60 text-slate-700 rounded-tl-none"
                    }`}>
                    {msg.text}
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
            <div ref={chatEndRef} />
          </div>

          {/* Interactive Input Dashboard / Steps */}
          <div className="p-4 border-t border-slate-100 bg-slate-50/50">

            {/* Step 1: Localities Selection */}
            {chatStep === "locality" && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-1.5 max-h-[120px] overflow-y-auto">
                  {LOCALITY_OPTIONS.map(loc => {
                    const selected = tempLocalities.includes(loc);
                    return (
                      <button
                        key={loc}
                        onClick={() => toggleLocalitySelection(loc)}
                        className={`flex items-center gap-1 px-3 py-1.5 border rounded-xl text-[10px] font-mono transition-all cursor-pointer ${selected ? "bg-indigo-50 border-indigo-400 text-indigo-700 font-bold" : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50"
                          }`}
                      >
                        <MapPin className="h-3 w-3" />
                        {loc}
                      </button>
                    );
                  })}
                </div>
                <div className="flex justify-between items-center pt-2">
                  <span className="text-[10px] font-mono text-slate-450">{tempLocalities.length} selected</span>
                  <button
                    onClick={handleConfirmLocalities}
                    disabled={tempLocalities.length === 0}
                    className="flex items-center gap-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs tracking-wider uppercase rounded-xl py-2 px-4 shadow-sm font-mono active:scale-95 transition-all"
                  >
                    Confirm Localities
                  </button>
                </div>
              </div>
            )}

            {/* Step 2: Budget Slider */}
            {chatStep === "budget" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between font-mono text-xs">
                  <span className="text-slate-500">MAX_RENT_BUDGET:</span>
                  <span className="font-bold text-indigo-700 text-sm">₹{tempBudgetMax.toLocaleString()} / month</span>
                </div>
                <input
                  type="range"
                  min="5000"
                  max="100000"
                  step="1000"
                  value={tempBudgetMax}
                  onChange={(e) => setTempBudgetMax(parseInt(e.target.value))}
                  className="w-full accent-indigo-600 h-1 bg-slate-200 rounded-lg appearance-none cursor-pointer"
                />
                <div className="flex justify-end pt-2">
                  <button
                    onClick={handleConfirmBudget}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs tracking-wider uppercase rounded-xl py-2 px-4 shadow-sm font-mono active:scale-95 transition-all"
                  >
                    Confirm Budget
                  </button>
                </div>
              </div>
            )}

            {/* Step 3: BHK Pills */}
            {chatStep === "bhk" && (
              <div className="space-y-4">
                <div className="pill-group justify-center">
                  {[1, 2, 3].map(b => (
                    <button
                      key={b}
                      onClick={() => setTempBHK(b)}
                      className={`pill-btn py-3 px-6 ${tempBHK === b ? "active" : ""}`}
                    >
                      {b} BHK
                    </button>
                  ))}
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    onClick={handleConfirmBHK}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs tracking-wider uppercase rounded-xl py-2 px-4 shadow-sm font-mono active:scale-95 transition-all"
                  >
                    Confirm BHK
                  </button>
                </div>
              </div>
            )}

            {/* Step 4: Roommate Gender preference */}
            {chatStep === "roommate" && (
              <div className="space-y-4">
                <div className="pill-group justify-center">
                  {["male", "female", "any"].map(r => (
                    <button
                      key={r}
                      onClick={() => setTempRoommate(r)}
                      className={`pill-btn py-3 px-6 uppercase ${tempRoommate === r ? "active" : ""}`}
                    >
                      {r === "any" ? "Any Gender" : r}
                    </button>
                  ))}
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    onClick={handleConfirmRoommate}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs tracking-wider uppercase rounded-xl py-2 px-4 shadow-sm font-mono active:scale-95 transition-all"
                  >
                    Confirm Roommate
                  </button>
                </div>
              </div>
            )}

            {/* Step 5: Move In Month */}
            {chatStep === "move_in" && (
              <div className="space-y-4">
                <div className="flex flex-col gap-2">
                  <label className="text-[10px] font-bold text-slate-550 uppercase tracking-wider font-mono">Move-in month:</label>
                  <input
                    type="month"
                    value={tempMoveIn}
                    onChange={(e) => setTempMoveIn(e.target.value)}
                    className="month-input w-full"
                  />
                </div>
                <div className="flex justify-end pt-2">
                  <button
                    onClick={handleConfirmMoveIn}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs tracking-wider uppercase rounded-xl py-2 px-4 shadow-sm font-mono active:scale-95 transition-all"
                  >
                    Calculate Matches
                  </button>
                </div>
              </div>
            )}

            {/* Complete state confirmation status */}
            {chatStep === "complete" && (
              <div className="text-center py-2 text-xs font-mono text-emerald-600 font-bold">
                🎉 SEEKER_MATCH_CONCIERGE_CONNECTED
              </div>
            )}

          </div>

        </div>

        {/* Live Preferences Settings Override Panel */}
        {profile && chatStep === "complete" && (
          <div className="clean-panel p-6 bg-white border border-slate-100 rounded-2xl shadow-sm">
            <div className="flex items-center gap-2 mb-4 pb-4 border-b border-slate-100">
              <Sliders className="h-4.5 w-4.5 text-indigo-600" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider font-mono">Preferences Control Board</h3>
            </div>

            <div className="space-y-4 text-xs font-mono text-slate-600">
              {/* Localities select override */}
              <div className="flex flex-col gap-2">
                <span>LOCALITY_PREFERENCES:</span>
                <div className="flex flex-wrap gap-1">
                  {LOCALITY_OPTIONS.map(loc => {
                    const active = (profile.preferred_localities || []).includes(loc);
                    return (
                      <button
                        key={loc}
                        onClick={() => {
                          const currentLocs = profile.preferred_localities || [];
                          const updated = currentLocs.includes(loc)
                            ? currentLocs.filter(l => l !== loc)
                            : [...currentLocs, loc];
                          handleDirectUpdate("preferred_localities", updated);
                        }}
                        className={`px-2.5 py-1.5 border rounded-lg text-[9px] cursor-pointer transition-all ${active ? "bg-indigo-50 border-indigo-300 text-indigo-700 font-bold" : "bg-white border-slate-200 text-slate-400"
                          }`}
                      >
                        {loc}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Budget slider override */}
              <div className="flex flex-col gap-2 pt-2 border-t border-slate-100">
                <div className="flex justify-between">
                  <span>MAX_RENT_BUDGET:</span>
                  <span className="font-bold text-indigo-650">₹{profile.budget_max?.toLocaleString()} / month</span>
                </div>
                <input
                  type="range"
                  min="5000"
                  max="100000"
                  step="1000"
                  value={profile.budget_max || 25000}
                  onChange={(e) => handleDirectUpdate("budget_max", parseInt(e.target.value))}
                  className="w-full accent-indigo-600 h-1 bg-slate-150 rounded"
                />
              </div>

              {/* BHK & Roommate preference grid */}
              <div className="grid grid-cols-2 gap-4 pt-4 border-t border-slate-100">
                <div className="flex flex-col gap-1.5">
                  <span>DESIRED_BHK:</span>
                  <select
                    value={profile.bhk || 2}
                    onChange={(e) => handleDirectUpdate("bhk", parseInt(e.target.value))}
                    className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 outline-none text-slate-700 font-mono text-[11px] cursor-pointer"
                  >
                    <option value={1}>1 BHK</option>
                    <option value={2}>2 BHK</option>
                    <option value={3}>3 BHK</option>
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <span>ROOMMATE_GENDER:</span>
                  <select
                    value={profile.roommate_preference || "any"}
                    onChange={(e) => handleDirectUpdate("roommate_preference", e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1.5 outline-none text-slate-700 font-mono text-[11px] cursor-pointer"
                  >
                    <option value="any">ANY GENDER</option>
                    <option value="male">MALE</option>
                    <option value="female">FEMALE</option>
                  </select>
                </div>
              </div>

            </div>
          </div>
        )}

      </div>

      {/* Right Column: Live Matching Results */}
      <div className="lg:col-span-5 space-y-4">

        {/* Incoming Connection Requests Panel */}
        {incomingRequests.length > 0 && (
          <div className="clean-panel p-4 bg-emerald-50/50 border border-emerald-200/60 rounded-2xl shadow-sm space-y-3">
            <div className="flex items-center gap-1.5 text-xs text-emerald-800 font-bold uppercase tracking-wider font-mono">
              <UserCheck className="h-4.5 w-4.5 text-emerald-600 animate-bounce" />
              <span>Incoming Requests ({incomingRequests.length})</span>
            </div>
            <div className="space-y-2">
              {incomingRequests.map((req) => (
                <div
                  key={req.id}
                  className="p-3 bg-white border border-emerald-100 rounded-xl flex items-center justify-between gap-3 shadow-xs"
                >
                  <div className="min-w-0 flex-1">
                    <h5 className="font-bold text-xs text-slate-800 truncate">{req.name}</h5>
                    <span className="text-[10px] text-slate-400 font-mono truncate block mt-0.5">&gt;_ Redacted ID: {req.id}</span>
                  </div>
                  <button
                    onClick={() => handleAcceptRequest(req.id)}
                    disabled={acceptingId === req.id}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                  >
                    {acceptingId === req.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Check className="h-3 w-3" />
                    )}
                    <span>Accept</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between p-4 bg-white border border-slate-100 rounded-xl text-xs font-mono shadow-sm">
          <div className="flex items-center gap-1.5">
            <Users className="h-4 w-4 text-indigo-600" />
            <span className="text-slate-700 font-bold">COMPATIBLE_SEEKERS</span>
          </div>
          <span className="text-indigo-650 font-bold bg-indigo-50 px-2 py-0.5 rounded border border-indigo-100">
            {matches.length} matches
          </span>
        </div>

        <div className="p-3 bg-indigo-50/40 border border-indigo-100/70 rounded-xl text-[11px] text-indigo-800 leading-relaxed flex items-start gap-2 shadow-sm">
          <span className="text-sm select-none leading-none mt-0.5">💡</span>
          <p>
            <strong>Note:</strong> Once the other person accepts your request, you can view their full contact details (email and phone number).
          </p>
        </div>

        {matching && (
          <div className="flex flex-col justify-center items-center py-20 bg-white border border-slate-100 rounded-2xl">
            <Loader2 className="h-8 w-8 text-indigo-500 animate-spin" />
            <span className="text-xs text-slate-400 mt-2 font-mono">CALCULATING_MATCH_INDEX...</span>
          </div>
        )}

        {!matching && matches.length > 0 && (
          <div className="space-y-4 max-h-[calc(100vh-280px)] overflow-y-auto pr-1 scrollbar-thin">
            {matches.map((match, i) => (
              <MatchCard
                key={match.profile.id}
                match={match}
                index={i}
                currentSeekerId={currentSeekerId}
                onUpdateTrigger={onUpdateTrigger}
                onStartChat={onStartChat}
              />
            ))}
          </div>
        )}

        {!matching && matches.length === 0 && (
          <div className="p-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl text-xs font-mono bg-white leading-relaxed">
            {chatStep !== "complete"
              ? "AWAITING_WIZARD_COMPLETION_TO_COMPUTE_MATCHES..."
              : "NO_COMPATIBLE_FLATMATES_FOUND. Try adjusting localities or increasing your budget range."}
          </div>
        )}

      </div>

    </div>
  );
}
