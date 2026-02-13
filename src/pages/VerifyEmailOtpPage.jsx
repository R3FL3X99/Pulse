import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "../components/auth/AuthShell";
import { useAuth } from "../hooks/useAuth";

const OTP_LENGTH = 6;
const RESEND_SECONDS = 30;

export function VerifyEmailOtpPage() {
  const { verifyEmail, resendOtp } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState(location.state?.email || "");
  const [otp, setOtp] = useState(() => Array(OTP_LENGTH).fill(""));
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(RESEND_SECONDS);
  const inputRefs = useRef([]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((value) => (value > 0 ? value - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const code = useMemo(() => otp.join(""), [otp]);
  const canSubmit = code.length === OTP_LENGTH && !loading;

  const handleChange = (index, rawValue) => {
    const value = String(rawValue || "").replace(/\D/g, "");
    const nextOtp = [...otp];
    nextOtp[index] = value.slice(-1);
    setOtp(nextOtp);
    setError("");

    if (value && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, event) => {
    if (event.key === "Backspace" && !otp[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (event.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
    if (event.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event) => {
    const pasted = event.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;
    event.preventDefault();
    const nextOtp = Array(OTP_LENGTH)
      .fill("")
      .map((_, index) => pasted[index] || "");
    setOtp(nextOtp);
    setError("");
    const lastIndex = Math.min(pasted.length, OTP_LENGTH) - 1;
    if (lastIndex >= 0) inputRefs.current[lastIndex]?.focus();
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const safeEmail = String(email || "").trim().toLowerCase();
    if (!safeEmail) {
      setError("Enter your email address.");
      return;
    }
    if (code.length !== OTP_LENGTH) {
      setError("Enter the 6-digit code.");
      return;
    }

    setLoading(true);
    setError("");
    setSuccess("");
    try {
      const response = await verifyEmail({ email: safeEmail, otp: code });
      setSuccess(response.message || "Email verified successfully. Redirecting...");
      setTimeout(() => {
        navigate("/app/home", { replace: true });
      }, 2000);
    } catch (verificationError) {
      setError(verificationError.message || "Could not verify code. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (cooldown > 0) return;
    const safeEmail = String(email || "").trim().toLowerCase();
    if (!safeEmail) {
      setError("Enter your email address first.");
      return;
    }
    setLoading(true);
    setError("");
    setSuccess("");
    try {
      await resendOtp({ email: safeEmail });
      setCooldown(RESEND_SECONDS);
    } catch (resendError) {
      setError(resendError.message || "Could not resend code.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Verify your email"
      subtitle={
        email
          ? `Enter the 6-digit code sent to ${email}.`
          : "Enter your email and the 6-digit code we sent."
      }
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <label className="block">
          <span className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-slate-500">Email</span>
          <input
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className={`w-full rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:ring-2 ${
              error && !String(email || "").trim()
                ? "border border-red-500 focus:border-red-500 focus:ring-red-100"
                : "border border-black/15 focus:border-black/50 focus:ring-black/10"
            }`}
          />
        </label>

        <div className="flex items-center justify-between gap-2">
          {otp.map((digit, index) => (
            <input
              key={index}
              ref={(element) => {
                inputRefs.current[index] = element;
              }}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              value={digit}
              maxLength={1}
              onChange={(event) => handleChange(index, event.target.value)}
              onKeyDown={(event) => handleKeyDown(index, event)}
              onPaste={handlePaste}
              className={`h-11 w-11 rounded-xl border bg-slate-50 text-center text-base font-semibold text-slate-900 outline-none transition focus:ring-2 ${
                error ? "border-red-500 focus:border-red-500 focus:ring-red-100" : "border-black/15 focus:border-black/50 focus:ring-black/10"
              }`}
            />
          ))}
        </div>

        {error ? <p className="text-sm text-red-600">{error}</p> : null}
        {success ? (
          <p className="rounded-xl border border-emerald-500 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
            {success}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={!canSubmit}
          className="w-full rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          {loading ? "Verifying..." : "Verify Code"}
        </button>

        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0 || loading}
          className="w-full rounded-xl border border-black/15 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-black/[0.03] disabled:cursor-not-allowed disabled:text-slate-400"
        >
          {cooldown > 0 ? `Resend in ${cooldown}s` : "Resend code"}
        </button>
      </form>
    </AuthShell>
  );
}
