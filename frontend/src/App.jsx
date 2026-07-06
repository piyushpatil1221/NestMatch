import { useState, useEffect } from "react";
import Sidebar from "./components/Sidebar";
import Hero from "./components/Hero";
import SearchTab from "./components/SearchTab";
import MatchTab from "./components/MatchTab";
import Dashboard from "./components/Dashboard";
import FloatingChatbot from "./components/FloatingChatbot";
import Onboarding from "./components/Onboarding";
import Login from "./components/Login";
import Profile from "./components/Profile";
import ChatRoom from "./components/ChatRoom";
import TutorialTour from "./components/TutorialTour";
import { getProfile, getIncomingRequests, sendConsent, createListing, getChats, sendGroupMessage } from "./api";
import { Shield, LogOut, Bell, Check, Loader2, Plus, Send, MessageSquare } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

export default function App() {
  const [activeTab, setActiveTab] = useState(() => localStorage.getItem("activeTab") || "home");
  const [currentSeekerId, setCurrentSeekerId] = useState("");
  const [currentSeekerName, setCurrentSeekerName] = useState("");
  const [updateTrigger, setUpdateTrigger] = useState(0);
  const [authChecked, setAuthChecked] = useState(false);
  const [token, setToken] = useState(() => localStorage.getItem("token") || "");
  const [showLogin, setShowLogin] = useState(true);
  const [activeChat, setActiveChat] = useState(null);
  const [incomingRequests, setIncomingRequests] = useState([]);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showListFlatModal, setShowListFlatModal] = useState(false);
  const [flatTitle, setFlatTitle] = useState("");
  const [flatLocality, setFlatLocality] = useState("Powai");
  const [flatRent, setFlatRent] = useState("");
  const [flatDeposit, setFlatDeposit] = useState("");
  const [flatBHK, setFlatBHK] = useState(2);
  const [flatFurnishing, setFlatFurnishing] = useState("Semi-Furnished");
  const [flatAvailable, setFlatAvailable] = useState("2026-08");
  const [flatAmenities, setFlatAmenities] = useState("");
  const [flatRules, setFlatRules] = useState("");
  const [flatReqs, setFlatReqs] = useState("");
  const [flatDesc, setFlatDesc] = useState("");
  const [flatImage, setFlatImage] = useState("");
  const [submittingFlat, setSubmittingFlat] = useState(false);
  const [flatSuccessMsg, setFlatSuccessMsg] = useState("");
  const [acceptingId, setAcceptingId] = useState(null);
  const [showTutorial, setShowTutorial] = useState(false);

  useEffect(() => {
    if (currentSeekerId) {
      const completed = localStorage.getItem("nestmatch_tutorial_completed_" + currentSeekerId);
      if (completed !== "true") {
        setShowTutorial(true);
      }
    } else {
      setShowTutorial(false);
    }
  }, [currentSeekerId]);

  // Sharing Flat feature states
  const [sharingFlat, setSharingFlat] = useState(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareChats, setShareChats] = useState([]);
  const [loadingShareChats, setLoadingShareChats] = useState(false);
  const [sharingChatId, setSharingChatId] = useState(null);
  const [shareSuccessToast, setShareSuccessToast] = useState("");

  const handleShareToChatClick = async (listing) => {
    setSharingFlat(listing);
    setShowShareModal(true);
    setLoadingShareChats(true);
    try {
      const data = await getChats();
      // Only keep chats that are accepted/connected
      const connected = (data || []).filter(c => c.accepted === true);
      setShareChats(connected);
    } catch (err) {
      console.error("Failed to load chats for sharing:", err);
    } finally {
      setLoadingShareChats(false);
    }
  };

  const handleShareConfirm = async (chatId) => {
    if (sharingChatId || !sharingFlat) return;
    setSharingChatId(chatId);
    try {
      const flatPayload = {
        id: sharingFlat.id,
        title: sharingFlat.title,
        locality: sharingFlat.locality,
        city: sharingFlat.city || "Mumbai",
        rent: sharingFlat.rent,
        deposit: sharingFlat.deposit || 0,
        bhk: sharingFlat.bhk,
        furnishing: sharingFlat.furnishing,
        image_url: sharingFlat.image_url || "",
        feedback: {
          [currentSeekerId]: "liked"
        }
      };
      const textMsg = `[SHARED_FLAT:${JSON.stringify(flatPayload)}]`;

      await sendGroupMessage(chatId, textMsg);
      setShareSuccessToast("Property shared to chat successfully!");
      setTimeout(() => {
        setShareSuccessToast("");
        setShowShareModal(false);
        setSharingFlat(null);
      }, 2000);
    } catch (err) {
      console.error("Failed to share flat in chat:", err);
      alert("Failed to send flat details: " + (err.response?.data?.detail || err.message));
    } finally {
      setSharingChatId(null);
    }
  };

  // Sync active tab to localStorage
  useEffect(() => {
    localStorage.setItem("activeTab", activeTab);
  }, [activeTab]);

  // Search synchronization state from chatbot
  const [chatbotSearchResults, setChatbotSearchResults] = useState(null);
  const [chatbotSearchResponse, setChatbotSearchResponse] = useState("");
  const [dashboardTriggeredSearch, setDashboardTriggeredSearch] = useState("");

  // Check auth state on mount
  useEffect(() => {
    if (token) {
      getProfile()
        .then((profile) => {
          setCurrentSeekerId(profile.id);
          setCurrentSeekerName(profile.name);
        })
        .catch(() => {
          handleLogout();
        })
        .finally(() => {
          setAuthChecked(true);
        });
    } else {
      setAuthChecked(true);
    }
  }, [token]);

  const fetchRequests = async () => {
    if (!currentSeekerId) return;
    try {
      const data = await getIncomingRequests();
      setIncomingRequests(data || []);
    } catch (err) {
      console.error("Failed to fetch incoming requests:", err);
    }
  };

  useEffect(() => {
    if (!currentSeekerId) return;
    fetchRequests();
    const interval = setInterval(fetchRequests, 6000);
    return () => clearInterval(interval);
  }, [currentSeekerId]);

  const handleAcceptRequest = async (targetId) => {
    setAcceptingId(targetId);
    try {
      await sendConsent(currentSeekerId, targetId);
      await fetchRequests();
      triggerUpdate();
    } catch (err) {
      console.error("Failed to accept request:", err);
    } finally {
      setAcceptingId(null);
    }
  };

  const handleLoginSuccess = (newToken, userId, userName) => {
    localStorage.setItem("token", newToken);
    localStorage.setItem("seekerId", userId);
    localStorage.setItem("seekerName", userName);
    setToken(newToken);
    setCurrentSeekerId(userId);
    setCurrentSeekerName(userName);
    setShowLogin(false);
  };

  const handleListFlatSubmit = async (e) => {
    e.preventDefault();
    if (submittingFlat) return;
    setSubmittingFlat(true);
    try {
      const amenitiesList = flatAmenities.split(",").map(t => t.trim()).filter(Boolean);
      const rulesList = flatRules.split(",").map(t => t.trim()).filter(Boolean);

      const payload = {
        title: flatTitle,
        locality: flatLocality,
        city: "Mumbai",
        rent: parseInt(flatRent),
        deposit: parseInt(flatDeposit),
        bhk: parseInt(flatBHK),
        furnishing: flatFurnishing,
        available_from: flatAvailable,
        amenities: amenitiesList,
        rules: rulesList,
        requirements: flatReqs,
        description: flatDesc,
        image_url: flatImage
      };

      const res = await createListing(payload);
      setFlatSuccessMsg(res.message || res.data?.message || "Flat listed successfully!");

      // Reset form
      setFlatTitle("");
      setFlatRent("");
      setFlatDeposit("");
      setFlatAmenities("");
      setFlatRules("");
      setFlatReqs("");
      setFlatDesc("");
      setFlatImage("");

      setTimeout(() => {
        setFlatSuccessMsg("");
        setShowListFlatModal(false);
        triggerUpdate();
      }, 2500);
    } catch (err) {
      console.error(err);
      alert("Failed to list property: " + (err.response?.data?.detail || err.message));
    } finally {
      setSubmittingFlat(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("seekerId");
    setToken("");
    setCurrentSeekerId("");
    setCurrentSeekerName("");
    setActiveTab("home");
  };

  const triggerUpdate = () => {
    setUpdateTrigger(prev => prev + 1);
  };

  const handleUpdateListingsFromChatbot = (listings, response) => {
    setChatbotSearchResults(listings);
    setChatbotSearchResponse(response);
    setActiveTab("search");
  };

  const handleTriggerSearchFromDashboard = (query) => {
    setDashboardTriggeredSearch(query);
    setActiveTab("search");
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setActiveChat(null);
    if (tabId !== "search") {
      setChatbotSearchResults(null);
      setDashboardTriggeredSearch("");
    }
  };

  if (!authChecked) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f8f9fa]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-10 h-10 border-4 border-indigo-200 border-t-indigo-600 rounded-full animate-spin" />
          <span className="text-xs text-slate-400 font-mono uppercase tracking-wider">Initializing...</span>
        </div>
      </div>
    );
  }

  if (!token) {
    return showLogin ? (
      <Login
        onLogin={handleLoginSuccess}
        onSwitchToRegister={() => setShowLogin(false)}
      />
    ) : (
      <Onboarding
        onComplete={(newToken, userId, userName) => {
          handleLoginSuccess(newToken, userId, userName);
          setShowLogin(true);
        }}
      />
    );
  }

  return (
    <div className="flex min-h-screen bg-[#f4f5f7] app-container">

      {/* ──────────── Main Content Area ──────────── */}
      <div className="flex-1 flex flex-col min-w-0">

        {/* Top Bar */}
        <header className="top-bar">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-indigo-500 to-violet-600 rounded-xl shadow-md shadow-indigo-200/50">
              <Shield className="h-4.5 w-4.5 text-white" />
            </div>
            <div>
              <h1 className="text-sm font-extrabold tracking-wide text-slate-900 leading-none">NestMatch</h1>
              <span className="text-[9px] text-slate-400 font-light">
                Welcome, <span className="font-semibold text-indigo-600">{currentSeekerName}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => setShowNotifications(prev => !prev)}
                className={`p-2 rounded-xl border transition-all cursor-pointer active:scale-95 relative ${showNotifications
                    ? "bg-indigo-50 border-indigo-200 text-indigo-600"
                    : "bg-white border-slate-200 text-slate-400 hover:bg-slate-50 hover:text-slate-700"
                  }`}
              >
                <Bell className="h-4 w-4" />
                {incomingRequests.length > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white rounded-full flex items-center justify-center font-bold text-[8px] font-mono animate-bounce">
                    {incomingRequests.length}
                  </span>
                )}
              </button>

              <AnimatePresence>
                {showNotifications && (
                  <motion.div
                    initial={{ opacity: 0, y: -5, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -5, scale: 0.97 }}
                    className="absolute right-0 mt-2 w-80 bg-white border border-slate-100 rounded-2xl shadow-xl z-50 overflow-hidden"
                  >
                    <div className="px-4 py-3 border-b border-slate-100 flex justify-between items-center">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Incoming Requests</span>
                      <span className="text-[9px] font-bold bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full">
                        {incomingRequests.length}
                      </span>
                    </div>

                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-50 scrollbar-thin">
                      {incomingRequests.length === 0 ? (
                        <div className="p-6 text-center text-slate-400 text-[11px] font-light">
                          No pending requests
                        </div>
                      ) : (
                        incomingRequests.map((req) => (
                          <div key={req.id} className="p-3 flex items-center justify-between gap-3 hover:bg-slate-50/50 transition-colors">
                            <div className="min-w-0">
                              <span className="font-bold text-xs text-slate-800 block truncate">{req.name}</span>
                              <span className="text-[9px] text-slate-400 font-mono">{req.id}</span>
                            </div>
                            <button
                              onClick={() => handleAcceptRequest(req.id)}
                              disabled={acceptingId === req.id}
                              className="bg-emerald-500 hover:bg-emerald-600 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg transition-all flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50 shadow-sm"
                            >
                              {acceptingId === req.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Check className="h-3 w-3" />
                              )}
                              Accept
                            </button>
                          </div>
                        ))
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Logout */}
            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-2 border border-slate-200 hover:bg-red-50 hover:border-red-200 text-slate-400 hover:text-red-500 rounded-xl text-[10px] font-bold transition-all active:scale-95 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 px-6 lg:px-8 pb-8 overflow-y-auto">
          {activeChat ? (
            <ChatRoom
              currentSeekerId={currentSeekerId}
              chat={activeChat}
              onBack={() => setActiveChat(null)}
            />
          ) : (
            <>
              {activeTab === "home" && (
                <div className="space-y-8 max-w-4xl mx-auto">
                  {/* Incoming request banner */}
                  <AnimatePresence>
                    {incomingRequests.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -10 }}
                        className="p-4 bg-gradient-to-r from-indigo-50 to-violet-50 border border-indigo-100/80 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4"
                      >
                        <div className="flex items-center gap-3">
                          <span className="text-xl">🔔</span>
                          <div>
                            <h4 className="text-xs font-bold text-indigo-900">Connection Request</h4>
                            <p className="text-[11px] text-indigo-600/80 font-light mt-0.5">
                              {incomingRequests.length} pending roommate request(s) awaiting your acceptance.
                            </p>
                          </div>
                        </div>
                        <button
                          onClick={() => setActiveTab("match")}
                          className="px-4 py-2 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold text-[10px] uppercase rounded-xl transition-all shadow-md shadow-indigo-200/40 shrink-0 cursor-pointer active:scale-95"
                        >
                          View & Accept
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <Hero
                    onSearchClick={() => setActiveTab("search")}
                    onMatchClick={() => setActiveTab("match")}
                  />
                </div>
              )}

              {activeTab === "search" && (
                <SearchTab
                  currentSeekerId={currentSeekerId}
                  forceQuery={dashboardTriggeredSearch}
                  onUpdateTrigger={triggerUpdate}
                  onStartChat={(chat) => setActiveChat(chat)}
                  onShareToChat={handleShareToChatClick}
                />
              )}

              {activeTab === "match" && (
                <MatchTab
                  currentSeekerId={currentSeekerId}
                  onUpdateTrigger={triggerUpdate}
                  onStartChat={(chat) => setActiveChat(chat)}
                />
              )}

              {activeTab === "dashboard" && (
                <Dashboard
                  currentSeekerId={currentSeekerId}
                  onTriggerSearch={handleTriggerSearchFromDashboard}
                  key={updateTrigger}
                />
              )}

              {activeTab === "profile" && (
                <Profile
                  onProfileUpdate={(newName) => {
                    setCurrentSeekerName(newName);
                    triggerUpdate();
                  }}
                />
              )}
            </>
          )}
        </main>

        {/* Floating Chatbot */}
        <FloatingChatbot
          currentSeekerId={currentSeekerId}
          onUpdateListings={handleUpdateListingsFromChatbot}
        />
      </div>

      {/* ──────────── Right Sidebar ──────────── */}
      <Sidebar
        currentSeekerId={currentSeekerId}
        onSelectChat={(chat) => setActiveChat(chat)}
        activeChatId={activeChat ? activeChat.id : null}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onListFlat={() => setShowListFlatModal(true)}
      />

      {/* ──────────── List Your Flat Modal ──────────── */}
      <AnimatePresence>
        {showListFlatModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-100 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Header */}
              <div className="p-6 border-b border-slate-100 flex justify-between items-center">
                <div>
                  <h3 className="text-base font-extrabold text-slate-800 tracking-tight flex items-center gap-2">
                    <span className="p-1.5 bg-emerald-50 rounded-lg"><Plus className="h-4 w-4 text-emerald-600" /></span>
                    List Your Flat
                  </h3>
                  <p className="text-[10px] text-slate-400 font-light mt-1">
                    Your property will be live and searchable immediately
                  </p>
                </div>
                <button
                  onClick={() => setShowListFlatModal(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-sm font-bold transition-all cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleListFlatSubmit} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
                {flatSuccessMsg ? (
                  <div className="py-12 text-center space-y-3">
                    <span className="text-4xl">🎉</span>
                    <h4 className="text-sm font-extrabold text-emerald-600">{flatSuccessMsg}</h4>
                    <p className="text-slate-400 font-light">Your property is now live!</p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Left Column */}
                      <div className="space-y-3">
                        <div>
                          <label className="modal-label">Property Title</label>
                          <input type="text" required value={flatTitle} onChange={(e) => setFlatTitle(e.target.value)}
                            placeholder="e.g. Sunny 2BHK near Powai Lake" className="modal-input" />
                        </div>
                        <div>
                          <label className="modal-label">Image URL (Optional)</label>
                          <input type="url" value={flatImage} onChange={(e) => setFlatImage(e.target.value)}
                            placeholder="https://..." className="modal-input font-mono" />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="modal-label">Rent (₹/mo)</label>
                            <input type="number" required min="1" value={flatRent} onChange={(e) => setFlatRent(e.target.value)}
                              placeholder="₹" className="modal-input font-mono" />
                          </div>
                          <div>
                            <label className="modal-label">Deposit (₹)</label>
                            <input type="number" required min="1" value={flatDeposit} onChange={(e) => setFlatDeposit(e.target.value)}
                              placeholder="₹" className="modal-input font-mono" />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="modal-label">BHK</label>
                            <select value={flatBHK} onChange={(e) => setFlatBHK(parseInt(e.target.value))} className="modal-input">
                              <option value="1">1 BHK</option>
                              <option value="2">2 BHK</option>
                              <option value="3">3 BHK</option>
                              <option value="4">4 BHK</option>
                            </select>
                          </div>
                          <div>
                            <label className="modal-label">Furnishing</label>
                            <select value={flatFurnishing} onChange={(e) => setFlatFurnishing(e.target.value)} className="modal-input">
                              <option value="Fully Furnished">Fully Furnished</option>
                              <option value="Semi-Furnished">Semi-Furnished</option>
                              <option value="Unfurnished">Unfurnished</option>
                            </select>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="modal-label">Locality</label>
                            <select value={flatLocality} onChange={(e) => setFlatLocality(e.target.value)} className="modal-input">
                              {["Powai", "Bandra East", "Thane West", "Andheri West", "Dadar West", "Juhu", "Chembur", "Lower Parel", "Goregaon East", "Kandivali West", "Borivali East", "Malad West", "Vashi", "Andheri East", "Worli"].map((loc) => (
                                <option key={loc} value={loc}>{loc}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="modal-label">Available From</label>
                            <input type="text" required placeholder="2026-08" value={flatAvailable}
                              onChange={(e) => setFlatAvailable(e.target.value)} className="modal-input" />
                          </div>
                        </div>
                      </div>

                      {/* Right Column */}
                      <div className="space-y-3">
                        <div>
                          <label className="modal-label">Amenities (comma separated)</label>
                          <input type="text" value={flatAmenities} onChange={(e) => setFlatAmenities(e.target.value)}
                            placeholder="Wi-Fi, AC, Parking" className="modal-input" />
                        </div>
                        <div>
                          <label className="modal-label">House Rules (comma separated)</label>
                          <input type="text" value={flatRules} onChange={(e) => setFlatRules(e.target.value)}
                            placeholder="No Pets, Vegetarian only" className="modal-input" />
                        </div>
                        <div>
                          <label className="modal-label">Tenant Requirements</label>
                          <input type="text" value={flatReqs} onChange={(e) => setFlatReqs(e.target.value)}
                            placeholder="e.g. Working professionals" className="modal-input" />
                        </div>
                        <div>
                          <label className="modal-label">Description</label>
                          <textarea required rows="4" value={flatDesc} onChange={(e) => setFlatDesc(e.target.value)}
                            placeholder="Brief description of the listing..." className="modal-input" />
                        </div>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 mt-2">
                      <button type="button" onClick={() => setShowListFlatModal(false)}
                        className="px-4 py-2 border border-slate-200 text-slate-500 hover:bg-slate-50 font-bold rounded-xl transition-all cursor-pointer">
                        Cancel
                      </button>
                      <button type="submit" disabled={submittingFlat}
                        className="px-5 py-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shadow-md shadow-emerald-200/40">
                        {submittingFlat ? (<Loader2 className="h-3.5 w-3.5 animate-spin" />) : "List Flat"}
                      </button>
                    </div>
                  </>
                )}
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Share Flat to Chat Modal */}
      <AnimatePresence>
        {showShareModal && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-100 rounded-3xl max-w-md w-full shadow-2xl overflow-hidden flex flex-col"
            >
              {/* Header */}
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h3 className="text-base font-extrabold text-slate-800 tracking-tight flex items-center gap-2">
                    <span className="p-1.5 bg-indigo-50 rounded-lg"><MessageSquare className="h-4 w-4 text-indigo-600" /></span>
                    Share Flat to Chat
                  </h3>
                  {sharingFlat && (
                    <p className="text-[10px] text-slate-400 font-light mt-1 truncate max-w-[280px]">
                      Flat: {sharingFlat.title}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => {
                    setShowShareModal(false);
                    setSharingFlat(null);
                  }}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-sm font-bold transition-all cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Body */}
              <div className="p-6 space-y-4">
                {shareSuccessToast ? (
                  <div className="py-8 text-center space-y-3">
                    <span className="text-3xl">🎉</span>
                    <h4 className="text-sm font-extrabold text-indigo-600">{shareSuccessToast}</h4>
                    <p className="text-slate-400 font-light text-[11px]">Co-seekers can view flat details in the chat room.</p>
                  </div>
                ) : (
                  <>
                    <p className="text-[11px] text-slate-400 font-light leading-relaxed">
                      Select one of your connected co-seekers or owners to share this listing with them directly in your chat room.
                    </p>

                    {loadingShareChats ? (
                      <div className="flex justify-center items-center py-8">
                        <Loader2 className="h-6 w-6 text-indigo-500 animate-spin" />
                      </div>
                    ) : shareChats.length === 0 ? (
                      <div className="p-8 text-center text-slate-450 border border-dashed border-slate-200 rounded-2xl text-[11px] bg-slate-50/50">
                        No active connections yet. Connect with a roommate or owner to start sharing flats!
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-60 overflow-y-auto pr-1 scrollbar-thin">
                        {shareChats.map((c) => {
                          const isSharingThis = sharingChatId === c.id;
                          return (
                            <button
                              key={c.id}
                              onClick={() => handleShareConfirm(c.id)}
                              disabled={sharingChatId !== null}
                              className="w-full text-left p-3.5 rounded-2xl text-xs flex items-center justify-between transition-all hover:bg-indigo-50/50 border border-slate-100 hover:border-indigo-200/60 cursor-pointer disabled:opacity-50"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="font-extrabold text-slate-800 truncate">{c.other_user.name}</div>
                                <div className="text-[10px] text-slate-400 font-mono mt-0.5">{c.other_user.id}</div>
                              </div>
                              <span className="p-1.5 bg-indigo-50 text-indigo-600 rounded-lg hover:bg-indigo-100 shrink-0">
                                {isSharingThis ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Send className="h-3.5 w-3.5" />
                                )}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </>
                )}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      {/* Interactive Onboarding Tutorial Tour */}
      <TutorialTour 
        active={showTutorial}
        currentSeekerId={currentSeekerId}
        onComplete={() => {
          localStorage.setItem("nestmatch_tutorial_completed_" + currentSeekerId, "true");
          setShowTutorial(false);
        }}
      />
    </div>
  );
}
