import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthShell } from "../components/auth/AuthShell";
import { useAuth } from "../hooks/useAuth";

export function ForgotPasswordPage() {
  const { forgotPassword } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

  const onSubmit = async (event) => {
    event.preventDefault();
    setLoading(true);
    setStatus({ type: "", message: "" });

    try {
      const response = await forgotPassword({ email });
      setStatus({ type: "success", message: response.message });
      navigate("/reset-password", {
        state: {
          email: String(email || "").trim().toLowerCase(),
          requested: true,
          message: response.message,
        },
      });
    } catch (err) {
      setStatus({ type: "error", message: err.message || "Request failed." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Reset password"
      subtitle="Enter your email and we will send a reset code."
      footer={
        <Link className="text-slate-900 hover:text-slate-700" to="/login">
          Back to sign in
        </Link>
      }
    >
      <form className="space-y-3" onSubmit={onSubmit}>
        <label className="block">
          <span className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-slate-500">Email</span>
          <input
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="w-full rounded-xl border border-black/15 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-black/50 focus:ring-2 focus:ring-black/10"
          />
        </label>

        {status.message ? (
          <p className={`text-sm ${status.type === "error" ? "text-slate-900" : "text-slate-700"}`}>
            {status.message}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          {loading ? "Sending..." : "Send reset code"}
        </button>
      </form>
    </AuthShell>
  );
}
