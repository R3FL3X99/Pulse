import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "../components/auth/AuthShell";
import { useAuth } from "../hooks/useAuth";

function validatePassword(value) {
  const password = String(value || "");
  if (password.length < 8) return "Use at least 8 characters.";
  if (!/[A-Z]/.test(password)) return "Add one uppercase letter.";
  if (!/[a-z]/.test(password)) return "Add one lowercase letter.";
  if (!/[0-9]/.test(password)) return "Add one number.";
  return "";
}

export function ResetPasswordPage() {
  const { verifyResetOtp, resetPassword, forgotPassword } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const prefillEmail = useMemo(() => String(location.state?.email || ""), [location.state?.email]);
  const requestNotice = String(location.state?.message || "");

  const [email, setEmail] = useState(prefillEmail);
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [isOtpVerified, setIsOtpVerified] = useState(false);
  const [status, setStatus] = useState({ type: "", message: "" });

  const passwordError = validatePassword(newPassword);
  const passwordMismatch = confirmPassword && confirmPassword !== newPassword;

  const onVerifyOtp = async () => {
    if (!email.trim() || !otp.trim()) {
      setStatus({ type: "error", message: "Email and reset code are required." });
      return;
    }

    setVerifying(true);
    setStatus({ type: "", message: "" });
    try {
      const response = await verifyResetOtp({ email, otp });
      setIsOtpVerified(true);
      setStatus({ type: "success", message: response.message || "Reset code verified." });
    } catch (err) {
      setIsOtpVerified(false);
      setStatus({ type: "error", message: err.message || "Invalid or expired reset code." });
    } finally {
      setVerifying(false);
    }
  };

  const onResend = async () => {
    if (!email.trim()) {
      setStatus({ type: "error", message: "Enter your email first." });
      return;
    }
    setLoading(true);
    setStatus({ type: "", message: "" });
    try {
      const response = await forgotPassword({ email });
      setIsOtpVerified(false);
      setOtp("");
      setStatus({ type: "success", message: response.message });
    } catch (err) {
      setStatus({ type: "error", message: err.message || "Could not resend code." });
    } finally {
      setLoading(false);
    }
  };

  const onSubmit = async (event) => {
    event.preventDefault();
    if (passwordError) {
      setStatus({ type: "error", message: passwordError });
      return;
    }
    if (passwordMismatch) {
      setStatus({ type: "error", message: "Passwords do not match." });
      return;
    }

    setLoading(true);
    setStatus({ type: "", message: "" });
    try {
      const response = await resetPassword({ email, otp, newPassword });
      navigate("/login", {
        replace: true,
        state: {
          resetSuccess: true,
          message: response.message || "Password reset successful. Sign in with your new password.",
          email: String(email || "").trim().toLowerCase(),
        },
      });
    } catch (err) {
      setStatus({ type: "error", message: err.message || "Could not reset password." });
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Set new password"
      subtitle="Verify your reset code and choose a new password."
      footer={
        <Link className="text-slate-900 hover:text-slate-700" to="/login">
          Back to sign in
        </Link>
      }
    >
      <form className="space-y-3" onSubmit={onSubmit}>
        {requestNotice ? (
          <div className="rounded-xl border border-black/10 bg-slate-100 px-3 py-2 text-xs text-slate-600">{requestNotice}</div>
        ) : null}

        <Field label="Email" type="email" value={email} onChange={setEmail} />
        <Field label="Reset code" type="text" value={otp} onChange={setOtp} inputMode="numeric" />

        <div className="flex gap-2">
          <button
            type="button"
            onClick={onVerifyOtp}
            disabled={verifying || loading}
            className="flex-1 rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {verifying ? "Verifying..." : "Verify code"}
          </button>
          <button
            type="button"
            onClick={onResend}
            disabled={loading || verifying}
            className="flex-1 rounded-xl border border-black/15 bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:border-black/40 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Resend code
          </button>
        </div>

        <Field label="New password" type="password" value={newPassword} onChange={setNewPassword} />
        <Field label="Confirm password" type="password" value={confirmPassword} onChange={setConfirmPassword} />

        {passwordError ? <p className="text-xs text-slate-600">{passwordError}</p> : null}
        {passwordMismatch ? <p className="text-xs text-slate-900">Passwords do not match.</p> : null}
        {status.message ? (
          <p className={`text-sm ${status.type === "error" ? "text-slate-900" : "text-slate-700"}`}>{status.message}</p>
        ) : null}

        <button
          type="submit"
          disabled={loading || verifying || !email.trim() || !otp.trim() || !newPassword || !confirmPassword}
          className="w-full rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          {loading ? "Saving..." : isOtpVerified ? "Save new password" : "Reset password"}
        </button>
      </form>
    </AuthShell>
  );
}

function Field({ label, type, value, onChange, inputMode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-slate-500">{label}</span>
      <input
        required
        type={type}
        value={value}
        inputMode={inputMode}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-xl border border-black/15 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:border-black/50 focus:ring-2 focus:ring-black/10"
      />
    </label>
  );
}
