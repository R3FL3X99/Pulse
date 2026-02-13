import { apiFetch } from "./http";

export async function loginUser({ email, password }) {
  return apiFetch("/auth/login", {
    method: "POST",
    body: { email, password },
  });
}

export async function registerUser({ name, email, password }) {
  return apiFetch("/auth/register", {
    method: "POST",
    body: { name, email, password },
  });
}

export async function verifyEmailOtp({ email, otp }) {
  return apiFetch("/auth/verify-email", {
    method: "POST",
    body: { email, otp },
  });
}

export async function resendEmailOtp({ email }) {
  return apiFetch("/auth/resend-otp", {
    method: "POST",
    body: { email },
  });
}

export async function requestPasswordReset({ email }) {
  return apiFetch("/auth/forgot-password", {
    method: "POST",
    body: { email },
  });
}

export async function verifyPasswordResetOtp({ email, otp }) {
  return apiFetch("/auth/verify-reset-otp", {
    method: "POST",
    body: { email, otp },
  });
}

export async function resetPassword({ email, otp, newPassword }) {
  return apiFetch("/auth/reset-password", {
    method: "POST",
    body: { email, otp, newPassword },
  });
}

export async function fetchCurrentUser(token) {
  return apiFetch("/auth/me", { token });
}

export async function updateCurrentProfile(payload, token) {
  return apiFetch("/auth/profile", {
    method: "PATCH",
    body: payload,
    token,
  });
}
