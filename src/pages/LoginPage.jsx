import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "../components/auth/AuthShell";
import { useAuth } from "../hooks/useAuth";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const verifiedFromState = Boolean(location.state?.verified);
  const verifiedEmail = String(location.state?.email || "");
  const resetSuccess = Boolean(location.state?.resetSuccess);
  const resetMessage = String(location.state?.message || "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const onSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setError("");

    try {
      await login({ email, password });
      navigate(location.state?.from || "/app/home", { replace: true });
    } catch (err) {
      const message = err.message || "Could not sign in.";
      setError(message);
      if (message.toLowerCase().includes("verify your email")) {
        navigate("/verify-email", { state: { email }, replace: true });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to continue building your feed."
      footer={
        <>
          New here?{" "}
          <Link className="text-slate-900 hover:text-slate-700" to="/register">
            Create an account
          </Link>
        </>
      }
    >
      <form className="space-y-3" onSubmit={onSubmit}>
        {verifiedFromState ? (
          <div className="rounded-xl border border-emerald-500 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            Email verified{verifiedEmail ? ` for ${verifiedEmail}` : ""}. You can sign in now.
          </div>
        ) : null}
        {resetSuccess ? (
          <div className="rounded-xl border border-emerald-500 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {resetMessage || "Password reset successful. You can sign in now."}
          </div>
        ) : null}
        <Field label="Email" type="email" value={email} onChange={setEmail} />
        <Field label="Password" type="password" value={password} onChange={setPassword} />

        {error ? <p className="text-sm text-slate-900">{error}</p> : null}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>

      <div className="mt-4 text-right text-sm">
        <Link className="text-slate-500 transition hover:text-slate-800" to="/forgot-password">
          Forgot password?
        </Link>
      </div>
    </AuthShell>
  );
}

function Field({ label, type, value, onChange }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-slate-500">{label}</span>
      <input
        required
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-black/15 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-black/50 focus:ring-2 focus:ring-black/10"
      />
    </label>
  );
}
