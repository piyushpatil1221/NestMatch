import { useState } from "react";
import { register } from "../api";
import { User, Mail, Calendar, MapPin, IndianRupee, Home, Users, ChevronRight, ChevronLeft, Check, Loader2, Sparkles, Phone } from "lucide-react";

const LIFESTYLE_OPTIONS = [
  { id: "fitness_enthusiast", label: "🏋️ Fitness", color: "from-blue-500 to-cyan-500" },
  { id: "early_riser", label: "🌅 Early Riser", color: "from-amber-400 to-orange-500" },
  { id: "non_smoker", label: "🚭 Non-Smoker", color: "from-emerald-400 to-green-500" },
  { id: "vegetarian", label: "🥗 Vegetarian", color: "from-lime-400 to-green-500" },
  { id: "non_veg", label: "🍖 Non-Veg", color: "from-red-400 to-rose-500" },
  { id: "social", label: "🎉 Party Lover", color: "from-purple-400 to-pink-500" },
  { id: "bookworm", label: "📚 Bookworm", color: "from-indigo-400 to-blue-500" },
  { id: "pet_lover", label: "🐾 Pet Lover", color: "from-yellow-400 to-amber-500" },
  { id: "yoga_practitioner", label: "🧘 Yoga", color: "from-teal-400 to-cyan-500" },
  { id: "gamer", label: "🎮 Gamer", color: "from-violet-500 to-purple-600" },
  { id: "night_owl", label: "🌙 Night Owl", color: "from-slate-500 to-zinc-600" },
  { id: "introvert", label: "🏠 Introvert", color: "from-stone-400 to-slate-500" },
  { id: "creative", label: "🎨 Creative", color: "from-pink-400 to-rose-500" },
  { id: "minimalist", label: "🏃 Minimalist", color: "from-gray-400 to-slate-500" },
  { id: "remote_worker", label: "💻 Remote Worker", color: "from-sky-400 to-blue-500" },
  { id: "foodie", label: "🍕 Foodie", color: "from-orange-400 to-red-500" },
];

const LOCALITIES = [
  "Andheri West", "Andheri East", "Bandra East", "Powai", "Goregaon East",
  "Malad West", "Kandivali West", "Borivali East", "Thane West", "Vashi",
  "Lower Parel", "Dadar West", "Chembur", "Worli", "Juhu",
];

export default function Onboarding({ onComplete }) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [credentials, setCredentials] = useState(null);

  const [form, setForm] = useState({
    name: "",
    phone: "",
    gender: "male",
    age: "",
    lifestyle_tags: [],
    preferred_localities: [],
    budget_min: 10000,
    budget_max: 30000,
    bhk: 2,
    move_in_month: "",
    roommate_preference: "any",
    email: "",
    bio: "",
  });

  const updateField = (field, value) => setForm(prev => ({ ...prev, [field]: value }));

  const toggleTag = (tag) => {
    setForm(prev => ({
      ...prev,
      lifestyle_tags: prev.lifestyle_tags.includes(tag)
        ? prev.lifestyle_tags.filter(t => t !== tag)
        : [...prev.lifestyle_tags, tag],
    }));
  };

  const toggleLocality = (loc) => {
    setForm(prev => ({
      ...prev,
      preferred_localities: prev.preferred_localities.includes(loc)
        ? prev.preferred_localities.filter(l => l !== loc)
        : [...prev.preferred_localities, loc],
    }));
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError("");
    try {
      const data = await register({
        ...form,
        age: parseInt(form.age) || 0,
      });
      setCredentials(data);
      setStep(4); // Show credentials screen
    } catch (err) {
      setError(typeof err === "string" ? err : err?.detail || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleEnterApp = () => {
    if (credentials) {
      onComplete(credentials.token, credentials.user_id, credentials.name);
    }
  };

  const canProceed = () => {
    if (step === 1) return form.name.trim() && form.age && form.phone.trim();
    if (step === 2) return form.lifestyle_tags.length >= 2;
    if (step === 3) return form.email.includes("@");
    return true;
  };

  return (
    <div className="onboarding-container">
      <div className="onboarding-card">

        {/* Progress indicator */}
        {step <= 3 && (
          <div className="onboarding-progress">
            {[1, 2, 3].map(s => (
              <div key={s} className={`progress-step ${s === step ? "active" : s < step ? "done" : ""}`}>
                {s < step ? <Check className="h-3.5 w-3.5" /> : s}
              </div>
            ))}
            <div className="progress-line">
              <div className="progress-fill" style={{ width: `${((step - 1) / 2) * 100}%` }} />
            </div>
          </div>
        )}

        {/* Step 1: Personal Details */}
        {step === 1 && (
          <div className="onboarding-step">
            <div className="step-header">
              <Sparkles className="h-6 w-6 text-indigo-500" />
              <h2>Tell us about yourself</h2>
              <p>Let's get to know you so we can find your perfect match.</p>
            </div>

            <div className="form-group">
              <label>Your Name</label>
              <div className="input-with-icon">
                <User className="h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Enter your full name"
                  value={form.name}
                  onChange={e => updateField("name", e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Phone Number</label>
              <div className="input-with-icon">
                <Phone className="h-4 w-4 text-slate-400" />
                <input
                  type="tel"
                  placeholder="e.g. +91-9876543210"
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
                  max="80"
                  value={form.age}
                  onChange={e => updateField("age", e.target.value)}
                />
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Lifestyle Tags */}
        {step === 2 && (
          <div className="onboarding-step">
            <div className="step-header">
              <Sparkles className="h-6 w-6 text-indigo-500" />
              <h2>Your Lifestyle</h2>
              <p>Pick at least 2 that describe you. This helps us find compatible flatmates.</p>
            </div>

            <div className="lifestyle-grid">
              {LIFESTYLE_OPTIONS.map(opt => (
                <button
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
        )}

        {/* Step 3: Email & Bio */}
        {step === 3 && (
          <div className="onboarding-step">
            <div className="step-header">
              <Mail className="h-6 w-6 text-indigo-500" />
              <h2>Almost there!</h2>
              <p>Add your email and a short bio. We'll send your login credentials.</p>
            </div>

            <div className="form-group">
              <label>Email Address</label>
              <div className="input-with-icon">
                <Mail className="h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  placeholder="you@example.com"
                  value={form.email}
                  onChange={e => updateField("email", e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label>Short Bio (optional)</label>
              <textarea
                placeholder="Tell potential flatmates about yourself..."
                value={form.bio}
                onChange={e => updateField("bio", e.target.value)}
                rows={3}
                className="bio-textarea"
              />
            </div>

            {error && (
              <div className="onboarding-error">{error}</div>
            )}
          </div>
        )}

        {/* Step 4: Success / Credentials */}
        {step === 4 && credentials && (
          <div className="onboarding-step credentials-step">
            <div className="success-icon">🎉</div>
            <h2>Welcome to NestMatch!</h2>
            <p>Your account has been created. Save these credentials:</p>

            <div className="credentials-box">
              <div className="cred-row">
                <span className="cred-label">User ID</span>
                <span className="cred-value">{credentials.user_id}</span>
              </div>
              <div className="cred-row">
                <span className="cred-label">Password</span>
                <span className="cred-value">{credentials.password}</span>
              </div>
              <div className="cred-row">
                <span className="cred-label">Email</span>
                <span className="cred-value">{credentials.email}</span>
              </div>
            </div>

            <p className="cred-note">
              📧 {credentials.email_status?.message || "Check your email for these credentials."}
            </p>

            <button className="primary-btn full-width" onClick={handleEnterApp}>
              <Sparkles className="h-4 w-4" />
              Enter NestMatch
            </button>
          </div>
        )}

        {/* Navigation buttons */}
        {step <= 3 && (
          <div className="onboarding-nav">
            {step > 1 && (
              <button className="nav-btn back" onClick={() => setStep(s => s - 1)}>
                <ChevronLeft className="h-4 w-4" /> Back
              </button>
            )}
            <div className="flex-1" />
            {step < 3 ? (
              <button
                className="nav-btn next"
                onClick={() => setStep(s => s + 1)}
                disabled={!canProceed()}
              >
                Next <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                className="nav-btn submit"
                onClick={handleSubmit}
                disabled={!canProceed() || loading}
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                {loading ? "Creating..." : "Create Account"}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
