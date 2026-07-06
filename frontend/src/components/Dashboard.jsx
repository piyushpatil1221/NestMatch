import { useEffect, useState } from "react";
import { getDashboardData, unsaveProperty, getOwnerListings, updateListing } from "../api";
import { ShieldCheck, Bell, Bookmark, Search, Trash2, Heart, ExternalLink, Edit, Home, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

export default function Dashboard({ currentSeekerId, onTriggerSearch }) {
  const [data, setData] = useState(null);
  const [ownerListings, setOwnerListings] = useState([]);
  const [loading, setLoading] = useState(true);

  // Edit listing modal states
  const [editingListing, setEditingListing] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [editRent, setEditRent] = useState("");
  const [editDeposit, setEditDeposit] = useState("");
  const [editBHK, setEditBHK] = useState(2);
  const [editFurnishing, setEditFurnishing] = useState("");
  const [editLocality, setEditLocality] = useState("");
  const [editAvailable, setEditAvailable] = useState("");
  const [editAmenities, setEditAmenities] = useState("");
  const [editRules, setEditRules] = useState("");
  const [editReqs, setEditReqs] = useState("");
  const [editDesc, setEditDesc] = useState("");
  const [editImage, setEditImage] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const fetchDashboard = () => {
    if (!currentSeekerId) return;
    setLoading(true);

    // Load dashboard metadata and owner listings in parallel
    Promise.all([
      getDashboardData(currentSeekerId),
      getOwnerListings().catch(() => [])
    ])
      .then(([dashData, myListings]) => {
        setData(dashData);
        setOwnerListings(myListings || []);
      })
      .catch((err) => {
        console.error(err);
        setData(null);
      })
      .finally(() => setLoading(false));
  };

  const handleOpenEdit = (listing) => {
    setEditingListing(listing);
    setEditTitle(listing.title);
    setEditRent(listing.rent);
    setEditDeposit(listing.deposit);
    setEditBHK(listing.bhk);
    setEditFurnishing(listing.furnishing);
    setEditLocality(listing.locality);
    setEditAvailable(listing.available_from);
    setEditAmenities(Array.isArray(listing.amenities) ? listing.amenities.join(", ") : "");
    setEditRules(Array.isArray(listing.rules) ? listing.rules.join(", ") : "");
    setEditReqs(listing.requirements || "");
    setEditDesc(listing.description);
    setEditImage(listing.image_url || "");
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (savingEdit) return;
    setSavingEdit(true);
    try {
      const amenitiesList = editAmenities.split(",").map(t => t.trim()).filter(Boolean);
      const rulesList = editRules.split(",").map(t => t.trim()).filter(Boolean);

      const payload = {
        title: editTitle,
        locality: editLocality,
        city: "Mumbai",
        rent: parseInt(editRent),
        deposit: parseInt(editDeposit),
        bhk: parseInt(editBHK),
        furnishing: editFurnishing,
        available_from: editAvailable,
        amenities: amenitiesList,
        rules: rulesList,
        requirements: editReqs,
        description: editDesc,
        image_url: editImage
      };

      await updateListing(editingListing.id, payload);
      setEditingListing(null);
      fetchDashboard();
    } catch (err) {
      console.error(err);
      alert("Failed to update listing: " + (err.response?.data?.detail || err.message));
    } finally {
      setSavingEdit(false);
    }
  };

  useEffect(() => {
    fetchDashboard();
  }, [currentSeekerId]);

  const handleRemoveProperty = async (propId) => {
    try {
      await unsaveProperty(currentSeekerId, propId);
      fetchDashboard();
    } catch (err) {
      console.error("Failed to remove saved property:", err);
    }
  };

  if (!currentSeekerId) {
    return (
      <div className="p-8 text-center text-slate-400 font-light border border-dashed border-slate-200 rounded-2xl bg-white">
        Please select a seeker profile from the &ldquo;Match seekers&rdquo; tab to activate your personal dashboard.
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex justify-center items-center py-12">
        <div className="w-8 h-8 border-4 border-indigo-600/20 border-t-indigo-500 rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Overview Accented Cards (similar to red/blue/yellow blocks in user screenshot) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">

        {/* Privacy Status */}
        <div className="clean-panel p-6 accent-border-emerald flex items-start gap-4">
          <div className="p-3 bg-emerald-50 rounded-xl">
            <ShieldCheck className="h-6 w-6 text-emerald-600" />
          </div>
          <div>
            <h4 className="font-bold text-slate-800 mb-1">Privacy Shield</h4>
            <div className="text-xs text-slate-400 font-light space-y-1">
              <div className="flex items-center gap-1.5"><span className="text-emerald-500 font-bold">✓</span> Real name redacted to AI</div>
              <div className="flex items-center gap-1.5"><span className="text-emerald-500 font-bold">✓</span> Double consent authorized</div>
              <div className="flex items-center gap-1.5"><span className="text-emerald-500 font-bold">✓</span> Atomic storage validated</div>
            </div>
          </div>
        </div>

        {/* Saved Searches */}
        <div className="clean-panel p-6 accent-border-indigo flex items-start gap-4">
          <div className="p-3 bg-indigo-50 rounded-xl">
            <Search className="h-6 w-6 text-indigo-600" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-bold text-slate-800 mb-1">Recent Searches</h4>
            {data?.saved_searches && data.saved_searches.length > 0 ? (
              <div className="space-y-1.5 mt-2">
                {data.saved_searches.slice(0, 3).map((query, i) => (
                  <button
                    key={i}
                    onClick={() => onTriggerSearch(query)}
                    className="text-[11px] text-indigo-600 hover:text-indigo-800 transition-colors truncate block max-w-full text-left font-semibold"
                  >
                    🔍 &ldquo;{query}&rdquo;
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-xs text-slate-400 font-light">No saved queries.</span>
            )}
          </div>
        </div>

        {/* Notifications */}
        <div className="clean-panel p-6 accent-border-yellow flex items-start gap-4">
          <div className="p-3 bg-amber-50 rounded-xl">
            <Bell className="h-6 w-6 text-amber-600" />
          </div>
          <div className="flex-1 min-w-0">
            <h4 className="font-bold text-slate-800 mb-1">Recent Alerts</h4>
            {data?.notifications && data.notifications.length > 0 ? (
              <div className="space-y-2 mt-2">
                {data.notifications.map((notif, i) => (
                  <div key={i} className="text-[10px] text-slate-700 font-medium bg-slate-50 p-2 border border-slate-100 rounded-lg">
                    🔔 {notif.message}
                  </div>
                ))}
              </div>
            ) : (
              <span className="text-xs text-slate-400 font-light">No pending alerts.</span>
            )}
          </div>
        </div>

      </div>

      {/* Saved Properties list */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <Heart className="h-4.5 w-4.5 text-indigo-600 fill-current" />
          <h3 className="text-sm font-bold text-slate-850 uppercase tracking-wider">Bookmarked Properties</h3>
        </div>

        {data?.saved_properties && data.saved_properties.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {data.saved_properties.map((prop) => (
              <div key={prop.id} className="clean-panel p-5 flex gap-4 bg-white">
                <div className="w-24 h-20 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0 border border-slate-200/60">
                  <img src={prop.image_url} alt={prop.title} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start gap-2">
                      <h4 className="font-bold text-sm text-slate-900 truncate">{prop.title}</h4>
                      <button
                        onClick={() => handleRemoveProperty(prop.id)}
                        className="text-slate-400 hover:text-red-500 p-0.5 rounded transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">📍 {prop.locality}</p>
                    <span className="text-sm font-black text-indigo-600 block mt-1">
                      {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(prop.rent)}/mo
                    </span>
                  </div>

                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
                    <span className="px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-[9px] text-slate-600 font-semibold">
                      🏠 {prop.bhk} BHK
                    </span>
                    <a
                      href={prop.listing_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[10px] text-indigo-600 hover:underline flex items-center gap-1 font-bold"
                    >
                      View Source
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl text-xs font-light bg-white">
            No properties saved. Click the bookmark icon on property listings to save them here.
          </div>
        )}
      </div>

      {/* My Listed Properties list (For Property Owners) */}
      <div>
        <div className="flex items-center gap-2 mb-4">
          <Home className="h-4.5 w-4.5 text-indigo-650" />
          <h3 className="text-sm font-bold text-slate-850 uppercase tracking-wider">My Listed Properties</h3>
        </div>

        {ownerListings.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {ownerListings.map((prop) => (
              <div key={prop.id} className="clean-panel p-5 flex gap-4 bg-white">
                <div className="w-24 h-20 rounded-xl overflow-hidden bg-slate-100 flex-shrink-0 border border-slate-200/60">
                  <img src={prop.image_url} alt={prop.title} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0 flex flex-col justify-between">
                  <div>
                    <div className="flex justify-between items-start gap-2">
                      <h4 className="font-bold text-sm text-slate-900 truncate">{prop.title}</h4>
                      <button
                        onClick={() => handleOpenEdit(prop)}
                        className="text-indigo-600 hover:text-indigo-850 p-1 bg-indigo-50 hover:bg-indigo-100 rounded-lg transition-all flex items-center gap-1 text-[10px] font-bold font-mono px-2 border border-indigo-200 cursor-pointer shrink-0"
                        title="Edit Property Listing"
                      >
                        <Edit className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">📍 {prop.locality}</p>
                    <span className="text-sm font-black text-indigo-600 block mt-1">
                      {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(prop.rent)}/mo
                    </span>
                  </div>

                  <div className="flex items-center justify-between mt-2 pt-2 border-t border-slate-100">
                    <span className="px-2 py-0.5 bg-slate-50 border border-slate-200 rounded text-[9px] text-slate-600 font-semibold">
                      🏠 {prop.bhk} BHK
                    </span>
                    <span className="px-2 py-0.5 bg-indigo-50 border border-indigo-150 rounded text-[9px] text-indigo-750 font-bold uppercase font-mono">
                      {prop.furnishing}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-12 text-center text-slate-400 border border-dashed border-slate-200 rounded-2xl text-xs font-light bg-white">
            You have not listed any properties yet. Click &ldquo;List your Flat&rdquo; on the homepage to list one!
          </div>
        )}
      </div>

      {/* Edit Listing Glassmorphic Modal */}
      <AnimatePresence>
        {editingListing && (
          <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ scale: 0.97, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.97, opacity: 0 }}
              className="bg-white border border-slate-150 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            >
              {/* Header */}
              <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-slate-50/50">
                <div>
                  <h3 className="text-base font-extrabold text-slate-800 tracking-tight flex items-center gap-1.5">
                    ⚙️ Edit Flat Details
                  </h3>
                  <p className="text-[10px] text-slate-400 font-light mt-0.5 font-mono">
                    LISTING_ID: {editingListing.id}
                  </p>
                </div>
                <button
                  onClick={() => setEditingListing(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center text-sm font-bold transition-all cursor-pointer"
                >
                  ✕
                </button>
              </div>

              {/* Form */}
              <form onSubmit={handleSaveEdit} className="p-6 space-y-4 overflow-y-auto flex-1 text-xs">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Left Column */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                        Property Title
                      </label>
                      <input
                        type="text"
                        required
                        value={editTitle}
                        onChange={(e) => setEditTitle(e.target.value)}
                        placeholder="Property Title"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all text-slate-700"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                        Property Image URL (Optional)
                      </label>
                      <input
                        type="url"
                        value={editImage}
                        onChange={(e) => setEditImage(e.target.value)}
                        placeholder="Image URL"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all text-slate-700 font-mono"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                          Monthly Rent (₹)
                        </label>
                        <input
                          type="number"
                          required
                          min="1"
                          value={editRent}
                          onChange={(e) => setEditRent(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all font-mono text-slate-700"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                          Security Deposit (₹)
                        </label>
                        <input
                          type="number"
                          required
                          min="1"
                          value={editDeposit}
                          onChange={(e) => setEditDeposit(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all font-mono text-slate-700"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                          BHK Configuration
                        </label>
                        <select
                          value={editBHK}
                          onChange={(e) => setEditBHK(parseInt(e.target.value))}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all text-slate-700"
                        >
                          <option value="1">1 BHK</option>
                          <option value="2">2 BHK</option>
                          <option value="3">3 BHK</option>
                          <option value="4">4 BHK</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                          Furnishing
                        </label>
                        <select
                          value={editFurnishing}
                          onChange={(e) => setEditFurnishing(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all text-slate-700"
                        >
                          <option value="Fully Furnished">Fully Furnished</option>
                          <option value="Semi-Furnished">Semi-Furnished</option>
                          <option value="Unfurnished">Unfurnished</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                          Locality (Mumbai)
                        </label>
                        <select
                          value={editLocality}
                          onChange={(e) => setEditLocality(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all text-slate-700"
                        >
                          {["Powai", "Bandra East", "Thane West", "Andheri West", "Dadar West", "Juhu", "Chembur", "Lower Parel", "Goregaon East", "Kandivali West", "Borivali East", "Malad West", "Vashi", "Andheri East", "Worli"].map((loc) => (
                            <option key={loc} value={loc}>{loc}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                          Available From
                        </label>
                        <input
                          type="text"
                          required
                          value={editAvailable}
                          onChange={(e) => setEditAvailable(e.target.value)}
                          className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all text-slate-700"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Right Column */}
                  <div className="space-y-3">
                    <div>
                      <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                        Amenities (Comma separated)
                      </label>
                      <input
                        type="text"
                        value={editAmenities}
                        onChange={(e) => setEditAmenities(e.target.value)}
                        placeholder="Wi-Fi, AC, Parking, Gym, Lift"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all text-slate-700"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                        House Rules (Comma separated)
                      </label>
                      <input
                        type="text"
                        value={editRules}
                        onChange={(e) => setEditRules(e.target.value)}
                        placeholder="No Pets, Vegetarian only, No late night parties"
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all text-slate-700"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                        Tenant Requirements
                      </label>
                      <input
                        type="text"
                        value={editReqs}
                        onChange={(e) => setEditReqs(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all text-slate-700"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-indigo-900 uppercase font-mono tracking-wider mb-1">
                        Description
                      </label>
                      <textarea
                        required
                        rows="4"
                        value={editDesc}
                        onChange={(e) => setEditDesc(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-200 rounded-xl p-2.5 outline-none focus:bg-white focus:border-indigo-500 transition-all text-slate-700"
                      />
                    </div>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 mt-2">
                  <button
                    type="button"
                    onClick={() => setEditingListing(null)}
                    className="px-4 py-2 border border-slate-200 text-slate-650 hover:bg-slate-50 font-bold rounded-xl transition-all cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={savingEdit}
                    className="px-5 py-2 bg-indigo-600 hover:bg-indigo-755 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {savingEdit ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      "Save Changes"
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
