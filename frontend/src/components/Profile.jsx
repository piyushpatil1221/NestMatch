import { useState, useEffect } from "react";
import { getProfile, updateProfile } from "../api";
import { User, Mail, Calendar, Sparkles, Check, Loader2, Save, Phone } from "lucide-react";

const LIFESTYLE_OPTIONS = [
  { id: "fitness_enthusiast", label: "🏋️ Fitness" },
  { id: "early_riser", label: "🌅 Early Riser" },
  { id: "non_smoker", label: "🚭 Non-Smoker" },
  { id: "vegetarian", label: "🥗 Vegetarian" },
  { id: "non_veg", label: "🍖 Non-Veg" },
  { id: "social", label: "🎉 Party Lover" },
  { id: "bookworm", label: "📚 Bookworm" },
  { id: "pet_lover", label: "🐾 Pet Lover" },
  { id: "yoga_practitioner", label: "🧘 Yoga" },
  { id: "gamer", label: "🎮 Gamer" },
  { id: "night_owl", label: "🌙 Night Owl" },
  { id: "introvert", label: "🏠 Introvert" },
  { id: "creative", label: "🎨 Creative" },
  { id: "minimalist", label: "🏃 Minimalist" },
  { id: "remote_worker", label: "💻 Remote Worker" },
  { id: "foodie", label: "🍕 Foodie" },
];

export default function Profile({ onProfileUpdate }) {
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    id: "",
    email: "",
    name: "",
    phone: "",
    gender: "other",
    age: "",
    bio: "",
    lifestyle_tags: [],
  });

  useEffect(() => {
    loadProfile();
  }, []);

  const loadProfile = async () => {
    setLoading(true);
    try {
      const data = await getProfile();
      setForm({
        id: data.id,
        email: data.email,
        name: data.name,
        phone: data.phone || "",
        gender: data.gender || "other",
        age: data.age || "",
        bio: data.bio || "",
        lifestyle_tags: data.lifestyle_tags || [],
      });
    } catch (err) {
      setError("Failed to load profile details.");
    } finally {
      setLoading(false);
    }
  };

  const updateField = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const toggleTag = (tag) => {
    setForm(prev => ({
      ...prev,
      lifestyle_tags: prev.lifestyle_tags.includes(tag)
        ? prev.lifestyle_tags.filter(t => t !== tag)
        : [...prev.lifestyle_tags, tag],
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.age) return;
    if (form.lifestyle_tags.length < 2) {
      setError("Please select at least 2 lifestyle tags.");
      return;
    }

    setSaving(true);
    setSuccess(false);
    setError("");

    try {
      const updated = await updateProfile({
        name: form.name,
        phone: form.phone,
        gender: form.gender,
        age: parseInt(form.age) || 0,
        bio: form.bio,
        lifestyle_tags: form.lifestyle_tags,
      });
      setSuccess(true);
      if (onProfileUpdate) {
        onProfileUpdate(updated.name);
      }
      setTimeout(() => setSuccess(false), 3000);
    } catch (err) {
      setError(typeof err === "string" ? err : "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center items-center py-20 font-mono text-xs text-slate-500">
        <Loader2 className="h-5 w-5 animate-spin mr-2 text-indigo-650" />
        RETRIEVING_PROFILE_DATA...
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      <div className="clean-panel p-6 bg-white border border-slate-100 rounded-2xl shadow-sm">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-6">
          <div className="flex items-center gap-2">
            <User className="h-5 w-5 text-indigo-600" />
            <h2 className="text-sm font-bold text-slate-800 uppercase tracking-wider font-mono">User Profile Console</h2>
          </div>
          <span className="text-[10px] bg-indigo-50 border border-indigo-100 text-indigo-750 px-2.5 py-1 rounded-lg font-mono font-bold">
            USER_ID: {form.id}
          </span>
        </div>

        <form onSubmit={handleSave} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="form-group">
              <label>Full Name</label>
              <div className="input-with-icon">
                <User className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Enter your name"
                  value={form.name}
                  onChange={e => updateField("name", e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-group">
              <label>Email Address (ReadOnly)</label>
              <div className="input-with-icon">
                <Mail className="h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  value={form.email}
                  disabled
                  className="opacity-60 cursor-not-allowed"
                />
              </div>
            </div>

            <div className="form-group">
              <label>Phone Number</label>
              <div className="input-with-icon">
                <Phone className="h-4 w-4 text-slate-400" />
                <input
                  type="tel"
                  placeholder="Enter your phone number"
                  value={form.phone}
                  onChange={e => updateField("phone", e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Gender</label>
              <div className="pill-group">
                {["male", "female", "other"].map(g => (
                  <button
                    type="button"
                    key={g}
                    className={`pill-btn ${form.gender === g ? "active" : ""}`}
                    onClick={() => updateField("gender", g)}
                  >
                    {g === "male" ? "👨 Male" : g === "female" ? "👩 Female" : "🧑 Other"}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label>Age</label>
              <div className="input-with-icon">
                <Calendar className="h-4 w-4 text-slate-400" />
                <input
                  type="number"
                  placeholder="Your age"
                  min="18"
                  max="100"
                  value={form.age}
                  onChange={e => updateField("age", e.target.value)}
                  required
                />
              </div>
            </div>
          </div>

          <div className="form-group">
            <label>Short Bio</label>
            <textarea
              placeholder="Tell others about yourself..."
              value={form.bio}
              onChange={e => updateField("bio", e.target.value)}
              rows={3}
              className="bio-textarea w-full"
            />
          </div>

          <div className="form-group">
            <label>Lifestyle Preferences (select at least 2)</label>
            <div className="lifestyle-grid">
              {LIFESTYLE_OPTIONS.map(opt => (
                <button
                  type="button"
                  key={opt.id}
                  className={`lifestyle-block ${form.lifestyle_tags.includes(opt.id) ? "selected" : ""}`}
                  onClick={() => toggleTag(opt.id)}
                >
                  <span className="lifestyle-label">{opt.label}</span>
                  {form.lifestyle_tags.includes(opt.id) && (
                    <div className="lifestyle-check">
                      <Check className="h-3 w-3" />
                    </div>
                  )}
                </button>
              ))}
            </div>
            <p className="selection-count">
              {form.lifestyle_tags.length} selected {form.lifestyle_tags.length < 2 && "· pick at least 2"}
            </p>
          </div>

          {error && <div className="onboarding-error">{error}</div>}

          {success && (
            <div className="p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-650 rounded-xl text-xs font-mono text-center">
              🎉 PROFILE_UPDATED_SUCCESSFULLY
            </div>
          )}

          <div className="pt-4 border-t border-slate-100 flex justify-end">
            <button
              type="submit"
              disabled={saving || !form.name.trim() || !form.age || form.lifestyle_tags.length < 2}
              className="px-6 py-3.5 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold text-xs tracking-wider uppercase rounded-xl transition-colors shadow-sm flex items-center justify-center gap-2 cursor-pointer active:scale-95"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Save className="h-4 w-4" />
              )}
              {saving ? "SAVING_DATA..." : "SAVE_PROFILE"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
