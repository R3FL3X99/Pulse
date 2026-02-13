import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AuthShell } from "../components/auth/AuthShell";
import { useAuth } from "../hooks/useAuth";

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [confirmTouched, setConfirmTouched] = useState(false);

  const passwordMismatch =
    confirmTouched && confirmPassword.length > 0 && password !== confirmPassword;

  const onSubmit = async (event) => {
    event.preventDefault();
    setConfirmTouched(true);
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await register({ name, email, password });
      navigate("/verify-email", {
        replace: true,
        state: { email: response?.email || email },
      });
    } catch (err) {
      setError(err.message || "Could not create account.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create account"
      subtitle="Set up your profile and start posting."
      footer={
        <>
          Already have an account?{" "}
          <Link className="text-slate-900 hover:text-slate-700" to="/login">
            Sign in
          </Link>
        </>
      }
    >
      <form className="space-y-3" onSubmit={onSubmit}>
        <Field label="Name" type="text" value={name} onChange={setName} />
        <Field label="Email" type="email" value={email} onChange={setEmail} />
        <Field label="Password" type="password" value={password} onChange={setPassword} minLength={6} />
        <Field
          label="Confirm Password"
          type="password"
          value={confirmPassword}
          onChange={setConfirmPassword}
          minLength={6}
          hasError={passwordMismatch}
          onBlur={() => setConfirmTouched(true)}
        />
        {passwordMismatch ? <p className="text-sm text-red-600">Passwords do not match.</p> : null}

        {error ? <p className="text-sm text-red-600">{error}</p> : null}

        <button
          type="submit"
          disabled={loading || passwordMismatch}
          className="w-full rounded-xl bg-black px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          {loading ? "Creating..." : "Create Account"}
        </button>
      </form>
    </AuthShell>
  );
}

function Field({ label, type, value, onChange, minLength, hasError = false, onBlur }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[10px] uppercase tracking-[0.12em] text-slate-500">{label}</span>
      <input
        required
        minLength={minLength}
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        className={`w-full rounded-xl bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition focus:ring-2 ${
          hasError
            ? "border border-red-500 focus:border-red-500 focus:ring-red-100"
            : "border border-black/15 focus:border-black/50 focus:ring-black/10"
        }`}
      />
    </label>
  );
}
