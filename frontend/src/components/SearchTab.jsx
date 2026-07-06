import { useState, useEffect } from "react";
import { searchProperties, saveProperty, saveSearch, getDashboardData, unsaveProperty, getLocalListings, searchLocalListings, contactOwner } from "../api";
import ListingCard from "./ListingCard";
import { Search, Loader2, Compass, MapPin, Navigation, Info } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const EXAMPLES = [
  "Furnished 2BHK in Powai under 35000 with gym",
  "1BHK flat near Bandra East under 25000",
  "3BHK flat in Thane West under 40000 with parking"
];

export default function SearchTab({ currentSeekerId, forceQuery, onUpdateTrigger, onStartChat, onShareToChat }) {
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [sessionId] = useState(() => crypto.randomUUID());

  // Property Detail Modal & Inquiry State
  const [detailListing, setDetailListing] = useState(null);
  const [inquiryText, setInquiryText] = useState("");
  const [sendingInquiry, setSendingInquiry] = useState(false);
  const [successToast, setSuccessToast] = useState("");

  // Interactive Map Coordinates
  const [selectedProperty, setSelectedProperty] = useState(null);
  const [savedPropertyIds, setSavedPropertyIds] = useState(new Set());
  const [searchMode, setSearchMode] = useState("local"); // "local" or "external"

  // Local Filters
  const [maxBudget, setMaxBudget] = useState(120000);
  const [selectedBHK, setSelectedBHK] = useState("all");
  const [selectedFurnishing, setSelectedFurnishing] = useState("all");
  const [sortOption, setSortOption] = useState("ai");

  useEffect(() => {
    if (forceQuery) {
      setQuery(forceQuery);
      handleSearch(forceQuery);
    }
  }, [forceQuery]);

  const loadSavedProperties = () => {
    if (!currentSeekerId) return;
    getDashboardData(currentSeekerId)
      .then((data) => {
        const ids = new Set((data.saved_properties || []).map(p => p.id));
        setSavedPropertyIds(ids);
      })
      .catch(() => { });
  };

  useEffect(() => {
    loadSavedProperties();
  }, [currentSeekerId]);

  const handleOpenDetails = (listing) => {
    setDetailListing(listing);
    setInquiryText(`Hi! I am very interested in viewing your flat '${listing.title}'. Could you please share when I can come visit the property?`);
  };

  const handleSendInquiry = async () => {
    if (!inquiryText.trim() || sendingInquiry) return;
    setSendingInquiry(true);
    try {
      const res = await contactOwner(detailListing.id, inquiryText);
      setDetailListing(null);
      const chatObj = res.data || res;
      setSuccessToast("Inquiry sent successfully! Redirecting to chat room...");
      setTimeout(() => setSuccessToast(""), 4000);
      if (onStartChat) {
        onStartChat(chatObj);
      }
    } catch (err) {
      console.error(err);
      const errMsg = typeof err === "string" ? err : (err.response?.data?.detail || err.message || JSON.stringify(err));
      alert("Failed to send inquiry: " + errMsg);
    } finally {
      setSendingInquiry(false);
    }
  };

  const fetchLocalListings = async (searchQuery) => {
    setLoading(true);
    setError(null);
    setSelectedProperty(null);
    const q = searchQuery !== undefined ? searchQuery : query;
    try {
      const bhkVal = selectedBHK === "all" ? null : parseInt(selectedBHK);
      const furnishingVal = selectedFurnishing === "all" ? null : selectedFurnishing;

      const data = await getLocalListings({
        q: q || undefined,
        max_budget: maxBudget,
        bhk: bhkVal || undefined,
        furnishing: furnishingVal || undefined
      });

      const processed = data.map(item => ({
        ...item,
        availability: item.available_from,
        source_website: "NestMatch Direct",
        listing_url: "#",
        match_score: 95 - (item.rent % 13),
        ai_explanation: `This verified property in ${item.locality} is directly listed on NestMatch. It has ${item.bhk} BHK, is ${item.furnishing}, and features amenities like ${item.amenities.join(", ")}.`,
        match_reasons: [
          `Located in ${item.locality}`,
          `BHK is ${item.bhk} BHK`,
          `Furnishing: ${item.furnishing}`,
          `Verified direct listing`
        ]
      }));

      setResult({
        response: q
          ? `Found ${processed.length} local listings matching "${q}".`
          : `Showing all ${processed.length} verified listings available on NestMatch.`,
        listings: processed
      });

      if (processed.length > 0) {
        setSelectedProperty(processed[0]);
      }
    } catch (err) {
      setError({ blocked: false, explanation: String(err) });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (searchMode === "local") {
      fetchLocalListings();
    } else {
      setResult(null);
      setSelectedProperty(null);
    }
  }, [searchMode, maxBudget, selectedBHK, selectedFurnishing]);

  const handleSearch = async (searchQuery) => {
    const q = (searchQuery !== undefined ? searchQuery : query).trim();

    if (searchMode === "local") {
      await fetchLocalListings(q);
      return;
    }

    if (!q) return;

    setLoading(true);
    setError(null);
    setResult(null);
    setSelectedProperty(null);

    try {
      const data = await searchProperties(q, sessionId);
      setResult(data);
      if (data.listings && data.listings.length > 0) {
        setSelectedProperty(data.listings[0]);
      }

      if (currentSeekerId) {
        await saveSearch(currentSeekerId, q);
        if (onUpdateTrigger) onUpdateTrigger();
      }
    } catch (err) {
      if (err && err.blocked) {
        setError({ blocked: true, explanation: err.explanation });
      } else {
        setError({ blocked: false, explanation: String(err) });
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveProperty = async (prop) => {
    if (!currentSeekerId) return;
    try {
      await saveProperty(currentSeekerId, prop);
      loadSavedProperties();
      if (onUpdateTrigger) onUpdateTrigger();
    } catch (err) {
      console.error(err);
    }
  };

  const handleUnsaveProperty = async (propId) => {
    if (!currentSeekerId) return;
    try {
      await unsaveProperty(currentSeekerId, propId);
      loadSavedProperties();
      if (onUpdateTrigger) onUpdateTrigger();
    } catch (err) {
      console.error(err);
    }
  };

  const filteredListings = (result?.listings || [])
    .filter(item => {
      if (item.rent > maxBudget) return false;
      if (selectedBHK !== "all" && item.bhk !== parseInt(selectedBHK)) return false;
      if (selectedFurnishing !== "all" && item.furnishing !== selectedFurnishing) return false;
      return true;
    })
    .sort((a, b) => {
      if (sortOption === "rent_asc") return a.rent - b.rent;
      if (sortOption === "rent_desc") return b.rent - a.rent;
      return b.match_score - a.match_score;
    });

  return (
    <div className="space-y-6">

      {/* Search Mode Toggle */}
      <div className="flex gap-2 p-1 bg-slate-100/80 backdrop-blur-sm rounded-xl max-w-xs shadow-inner">
        <button
          onClick={() => { setSearchMode("local"); setQuery(""); }}
          className={`flex-1 py-2 text-[10px] font-extrabold font-mono uppercase tracking-wider rounded-lg transition-all cursor-pointer ${searchMode === "local"
              ? "bg-white text-indigo-650 shadow-sm border border-slate-200/40"
              : "text-slate-500 hover:bg-slate-200/50"
            }`}
        >
          🏠 Local Database
        </button>
        <button
          onClick={() => { setSearchMode("external"); setQuery(""); setResult(null); }}
          className={`flex-1 py-2 text-[10px] font-extrabold font-mono uppercase tracking-wider rounded-lg transition-all cursor-pointer ${searchMode === "external"
              ? "bg-white text-indigo-650 shadow-sm border border-slate-200/40"
              : "text-slate-500 hover:bg-slate-200/50"
            }`}
        >
          🌐 External Web
        </button>
      </div>

      {/* Search Input Container */}
      <div className="clean-panel p-6 bg-white border border-slate-100 rounded-2xl relative overflow-hidden shadow-sm">
        <div className="flex items-center gap-2 mb-2">
          <Compass className="h-5 w-5 text-indigo-600 animate-spin-slow" />
          <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
            {searchMode === "local" ? "Local Listings Console" : "External Search Console"}
          </h2>
        </div>
        <p className="text-xs text-slate-400 font-light mb-6">
          {searchMode === "local"
            ? "Instant retrieval of verified rental properties listed directly on the NestMatch platform."
            : "Real-time query grounding via Gemini AI to audit and retrieve active available listings from top external portals."}
        </p>

        {/* Suggestion Chips */}
        {searchMode === "external" && (
          <div className="flex flex-wrap gap-2 mb-4">
            {EXAMPLES.map((ex, i) => (
              <button
                key={i}
                onClick={() => { setQuery(ex); handleSearch(ex); }}
                className="text-[10px] font-bold text-indigo-650 hover:text-indigo-850 bg-indigo-50 border border-indigo-100 hover:border-indigo-300 px-3.5 py-1.5 rounded-xl transition-all cursor-pointer"
              >
                &gt; &ldquo;{ex}&rdquo;
              </button>
            ))}
          </div>
        )}

        {/* Search Bar Input */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-3.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder={
                searchMode === "local"
                  ? "Filter local properties by typing keyword (e.g. Andheri, Powai, Furnished)..."
                  : "Query system (e.g. 2bhk in Powai, furnished, under 40000)..."
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleSearch()}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl py-3.5 pl-11 pr-4 text-xs text-slate-800 placeholder-slate-400 focus:border-indigo-500 focus:bg-white outline-none transition-all font-mono"
            />
          </div>
          <button
            onClick={() => handleSearch()}
            disabled={loading || (searchMode === "external" && !query.trim())}
            className="px-6 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs tracking-wider uppercase rounded-xl transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4.5 w-4.5 animate-spin" />}
            {searchMode === "local" ? "FILTER_LOCAL" : "SEARCH_ONLINE"}
          </button>
        </div>
      </div>

      {/* Main grid panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

        {/* Listings column */}
        <div className="lg:col-span-8 space-y-4">

          {/* Filters console bar */}
          {(result || searchMode === "local") && (
            <div className="flex flex-wrap gap-4 items-center justify-between p-4 bg-white border border-slate-100 rounded-xl text-[11px] font-mono text-slate-500 shadow-sm">
              <div className="flex flex-wrap gap-4 items-center">

                {/* Budget Slider */}
                <div className="flex items-center gap-2">
                  <span>MAX_BUDGET:</span>
                  <input
                    type="range"
                    min="15000"
                    max="120000"
                    step="5000"
                    value={maxBudget}
                    onChange={(e) => setMaxBudget(parseInt(e.target.value))}
                    className="w-24 accent-indigo-500"
                  />
                  <span className="text-indigo-650 font-bold">₹{maxBudget / 1000}K</span>
                </div>

                {/* BHK selector */}
                <div className="flex items-center gap-2">
                  <span>BHK_TYPE:</span>
                  <select
                    value={selectedBHK}
                    onChange={(e) => setSelectedBHK(e.target.value)}
                    className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 outline-none text-slate-700 cursor-pointer"
                  >
                    <option value="all">ALL</option>
                    <option value="1">1 BHK</option>
                    <option value="2">2 BHK</option>
                    <option value="3">3 BHK</option>
                  </select>
                </div>
              </div>

              {/* Sorting selectors */}
              <div className="flex items-center gap-2">
                <span>SORT_BY:</span>
                <select
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded px-2.5 py-1 outline-none text-slate-700 cursor-pointer"
                >
                  <option value="ai">⭐ RECOMMENDED</option>
                  <option value="rent_asc">RENT_ASCENDING</option>
                  <option value="rent_desc">RENT_DESCENDING</option>
                </select>
              </div>
            </div>
          )}

          {/* Skeletons loader */}
          {loading && (
            <div className="space-y-4">
              {[1, 2].map(i => (
                <div key={i} className="p-6 bg-white border border-slate-100 rounded-2xl animate-pulse space-y-4 h-48">
                  <div className="h-4 bg-slate-250 rounded w-1/4" />
                  <div className="h-4 bg-slate-250 rounded w-1/2" />
                  <div className="h-12 bg-slate-250 rounded" />
                </div>
              ))}
            </div>
          )}

          {/* Error Verdicts */}
          {error?.blocked && (
            <div className="p-6 bg-red-50 border border-red-200 rounded-2xl">
              <h4 className="text-red-600 font-bold mb-1 font-mono">&gt;_ PRIVACY_GUARDIAN_INTERCEPT</h4>
              <p className="text-xs text-red-550 leading-relaxed font-light mt-2">{error.explanation}</p>
            </div>
          )}

          {error && !error.blocked && (
            <div className="p-6 bg-amber-50 border border-amber-200 rounded-2xl">
              <h4 className="text-amber-600 font-bold mb-1 font-mono">&gt;_ CONCIERGE_CONNECTION_TIMEOUT</h4>
              <p className="text-xs text-amber-550 leading-relaxed font-light mt-2">{error.explanation}</p>
            </div>
          )}

          {/* Listings results */}
          {result && (
            <>
              {/* Overview analysis text box */}
              <div className="p-4 bg-indigo-50/40 border border-indigo-100 rounded-xl mb-4 text-xs leading-relaxed text-slate-600 font-light">
                <span className="font-bold text-indigo-750 block mb-1 font-mono">&gt;_ CONCIERGE_OVERVIEW:</span>
                {result.response}
              </div>

              {filteredListings.length > 0 ? (
                filteredListings.map((listing) => (
                  <ListingCard
                    key={listing.id}
                    listing={listing}
                    isSaved={savedPropertyIds.has(listing.id)}
                    onSave={handleSaveProperty}
                    onUnsave={handleUnsaveProperty}
                    onOpenMap={setSelectedProperty}
                    onViewDetails={handleOpenDetails}
                    onShareToChat={onShareToChat}
                  />
                ))
              ) : (
                <div className="p-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl text-xs font-mono bg-white">
                  NO_ listings MATCH_CURRENT_FILTERS. Try modifying search parameters.
                </div>
              )}
            </>
          )}

          {!result && !loading && (
            <div className="p-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl text-xs font-mono bg-white">
              WAITING_FOR_QUERY_INPUT...
            </div>
          )}

        </div>

        {/* System telemetry offline map column */}
        <div className="lg:col-span-4 space-y-6">
          <div className="p-6 bg-white border border-slate-100 rounded-2xl sticky top-6 shadow-sm light-grid-bg">
            <div className="flex items-center gap-2 mb-4 pb-4 border-b border-slate-100">
              <Compass className="h-5 w-5 text-indigo-600" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider font-mono">Radar Map</h3>
            </div>

            {selectedProperty ? (
              <div className="space-y-4">
                {/* Interactive Map Visualizer */}
                <div className="aspect-[4/3] bg-slate-50 rounded-xl relative overflow-hidden border border-slate-200 flex flex-col items-center justify-center p-4">
                  {/* Scan line indicator */}
                  <div className="map-scan-line" />

                  {/* Direction telemetry labels */}
                  <div className="absolute top-3 right-3 text-[8px] text-slate-450 font-mono text-right leading-snug">
                    SYS_LAT: {selectedProperty.latitude?.toFixed(4)}<br />
                    SYS_LON: {selectedProperty.longitude?.toFixed(4)}
                  </div>

                  {/* Locator dot */}
                  <div className="z-10 relative flex flex-col items-center select-none">
                    <div className="w-8 h-8 rounded-full bg-indigo-500/20 flex items-center justify-center pulsing-dot">
                      <MapPin className="h-4.5 w-4.5 text-indigo-650" />
                    </div>
                    <span className="text-[9px] text-slate-700 font-bold bg-white/95 border border-slate-200 px-2 py-0.5 rounded mt-2 max-w-[120px] truncate shadow font-mono">
                      {selectedProperty.title}
                    </span>
                  </div>

                  <div className="absolute bottom-4 left-4 text-[9px] text-slate-500 bg-white/90 p-1.5 rounded border border-slate-200 flex items-center gap-1 font-mono shadow-sm">
                    <Navigation className="h-3 w-3 text-indigo-600" />
                    COMMUTE_OK
                  </div>
                </div>

                {/* Local Landmarks */}
                <div>
                  <h4 className="font-bold text-[10px] text-indigo-650 uppercase tracking-wider font-mono mb-2">&gt;_ LANDMARK_SCAN</h4>
                  <div className="space-y-3 text-xs text-slate-600 font-light">

                    <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl leading-relaxed">
                      <strong className="block text-slate-800 mb-1 font-mono text-[10px]">🚄 TRANSIT_COMMUTE</strong>
                      Nearest Station: {selectedProperty.distance_to_metro || "1.0 km"}.<br />
                      Estimated travel: {selectedProperty.travel_time || "10 mins"}.
                    </div>

                    <div className="p-3 bg-slate-50 border border-slate-100 rounded-xl leading-relaxed">
                      <strong className="block text-slate-800 mb-1 font-mono text-[10px]">🏥 INFRASTRUCTURE</strong>
                      Hospitals: {(selectedProperty.nearby_hospitals || []).join(", ") || "Hiranandani Medical Center"}.<br />
                      Restaurants: {(selectedProperty.nearby_restaurants || []).join(", ") || "Local dining options"}.
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-20 text-slate-450 text-xs font-mono font-light">
                SELECT_LISTING_TO_PLOT_COORDINATES
              </div>
            )}
          </div>
        </div>

      </div>

      {/* Property Details Modal Overlay */}
      <AnimatePresence>
        {detailListing && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              className="bg-white border border-slate-100 rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl space-y-0"
            >
              {/* Modal Cover Image */}
              <div className="relative h-48 bg-slate-100">
                <img
                  src={detailListing.image_url || "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80"}
                  alt={detailListing.title}
                  className="w-full h-full object-cover"
                />
                <button
                  onClick={() => setDetailListing(null)}
                  className="absolute top-4 right-4 w-8 h-8 rounded-full bg-black/40 hover:bg-black/60 text-white flex items-center justify-center text-sm font-bold border border-white/20 transition-all cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Modal Content Pane */}
              <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
                <div>
                  <span className="text-[9px] font-bold bg-indigo-50 border border-indigo-100 text-indigo-700 px-2.5 py-0.5 rounded-full uppercase tracking-wider font-mono">
                    🏠 {detailListing.bhk} BHK &bull; {detailListing.furnishing}
                  </span>
                  <h3 className="text-base font-extrabold text-slate-800 tracking-tight mt-2">{detailListing.title}</h3>
                  <p className="text-xs text-slate-400 font-light flex items-center gap-1 mt-1 font-mono">
                    📍 {detailListing.locality}, {detailListing.city}
                  </p>
                </div>

                {/* Price telemetry */}
                <div className="grid grid-cols-2 gap-4 bg-slate-50 border border-slate-100 p-4 rounded-2xl">
                  <div>
                    <span className="text-[9px] text-slate-400 uppercase font-extrabold font-mono tracking-wider">Monthly Rent</span>
                    <p className="text-lg font-black text-indigo-650 font-mono mt-0.5">
                      {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(detailListing.rent)}
                    </p>
                  </div>
                  <div>
                    <span className="text-[9px] text-slate-400 uppercase font-extrabold font-mono tracking-wider">Security Deposit</span>
                    <p className="text-lg font-black text-slate-800 font-mono mt-0.5">
                      {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(detailListing.deposit || (detailListing.rent * 2))}
                    </p>
                  </div>
                </div>

                {/* Description */}
                <div>
                  <h4 className="font-extrabold text-[10px] text-indigo-650 uppercase tracking-widest font-mono mb-1.5">&gt;_ DESCRIPTION</h4>
                  <p className="text-xs text-slate-550 leading-relaxed font-light">{detailListing.description}</p>
                </div>

                {/* House Rules & Requirements */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                  <div>
                    <h4 className="font-extrabold text-[10px] text-red-600 uppercase tracking-widest font-mono mb-1.5">&gt;_ HOUSE_RULES</h4>
                    <ul className="space-y-1.5">
                      {(detailListing.rules || []).map((rule, idx) => (
                        <li key={idx} className="text-xs text-slate-550 font-light flex items-center gap-1.5">
                          <span className="text-red-500 font-bold">&bull;</span> {rule}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-extrabold text-[10px] text-amber-600 uppercase tracking-widest font-mono mb-1.5">&gt;_ REQUIREMENTS</h4>
                    <p className="text-xs text-slate-550 font-light leading-relaxed">
                      {detailListing.requirements || "Verified tenants with stable background."}
                    </p>
                  </div>
                </div>

                {/* Amenities */}
                <div>
                  <h4 className="font-extrabold text-[10px] text-indigo-650 uppercase tracking-widest font-mono mb-2">&gt;_ AMENITIES</h4>
                  <div className="flex flex-wrap gap-1.5">
                    {(detailListing.amenities || []).map((amenity, idx) => (
                      <span key={idx} className="px-2.5 py-1 bg-white border border-slate-200 text-slate-600 font-bold text-[10px] rounded-lg shadow-sm font-mono">
                        ⚙️ {amenity}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Contact Owner Form */}
                <div className="border-t border-slate-100 pt-4 mt-2 space-y-3">
                  <div className="flex justify-between items-center">
                    <h4 className="font-extrabold text-[10px] text-emerald-600 uppercase tracking-widest font-mono">
                      💬 Contact Owner ({detailListing.owner_name})
                    </h4>
                    <span className="text-[9px] text-slate-400 font-mono">Simulated Acceptance</span>
                  </div>

                  <textarea
                    rows="3"
                    value={inquiryText}
                    onChange={(e) => setInquiryText(e.target.value)}
                    placeholder="Type your message to the owner here..."
                    className="w-full bg-slate-50 border border-slate-200 focus:border-indigo-500 focus:bg-white rounded-xl p-3 text-xs text-slate-700 placeholder-slate-400 outline-none transition-all font-mono"
                  />

                  <div className="flex gap-2 justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => setDetailListing(null)}
                      className="px-4 py-2 bg-slate-50 hover:bg-slate-150 border border-slate-200 text-slate-600 text-xs font-bold rounded-lg transition-all cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSendInquiry}
                      disabled={sendingInquiry || !inquiryText.trim()}
                      className="px-5 py-2 bg-indigo-600 hover:bg-indigo-750 text-white text-xs font-bold rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      {sendingInquiry ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        "Send Inquiry"
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Success Toast */}
      {successToast && (
        <div className="fixed bottom-6 right-6 bg-slate-900/90 backdrop-blur border border-emerald-500/50 text-white px-5 py-3.5 rounded-2xl shadow-2xl z-[100] flex items-center gap-2.5 max-w-sm animate-in fade-in slide-in-from-bottom-5 duration-300">
          <span className="text-base text-emerald-500 font-bold">✅</span>
          <p className="text-[11px] font-bold font-mono tracking-wide text-emerald-400">{successToast}</p>
        </div>
      )}
    </div>
  );
}
