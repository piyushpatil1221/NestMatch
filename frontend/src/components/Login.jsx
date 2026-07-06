import { useState } from "react";
import { login } from "../api";
import { Mail, Lock, Loader2, Sparkles, ArrowRight } from "lucide-react";

export default function Login({ onLogin, onSwitchToRegister }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) return;

    setLoading(true);
    setError("");

    try {
      const data = await login(email, password);
      onLogin(data.token, data.user_id, data.name);
    } catch (err) {
      setError(typeof err === "string" ? err : "Invalid email or password.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="onboarding-container">
      <div className="onboarding-card login-card">
        <div className="step-header">
          <div className="login-logo">
            <Sparkles className="h-8 w-8 text-indigo-500" />
          </div>
          <h2>Welcome Back</h2>
          <p>Log in to your NestMatch account</p>
        </div>

        <form onSubmit={handleLogin} className="login-form">
          <div className="form-group">
            <label>Email</label>
            <div className="input-with-icon">
              <Mail className="h-4 w-4 text-slate-400" />
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoFocus
              />
            </div>
          </div>

          <div className="form-group">
            <label>Password</label>
            <div className="input-with-icon">
              <Lock className="h-4 w-4 text-slate-400" />
              <input
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={e => setPassword(e.target.value)}
              />
            </div>
          </div>

          {error && <div className="onboarding-error">{error}</div>}

          <button
            type="submit"
            className="primary-btn full-width"
            disabled={loading || !email || !password}
          >
            {loading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ArrowRight className="h-4 w-4" />
            )}
            {loading ? "Logging in..." : "Log In"}
          </button>
        </form>

        <div className="login-divider">
          <span>or</span>
        </div>

        <button className="secondary-btn full-width" onClick={onSwitchToRegister}>
          Create a new account
        </button>
      </div>
    </div>
  );
}
