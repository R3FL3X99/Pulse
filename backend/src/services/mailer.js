const MAILER_BASE_URL = process.env.MAILER_BASE_URL || "https://mailer-api.codesensei.co";
const MAILER_API_KEY = process.env.MAILER_API_KEY || "";

function isMailerConfigured() {
  return Boolean(MAILER_API_KEY);
}

function getAuthHeaders() {
  if (!isMailerConfigured()) {
    throw new Error("Mailer API key is not configured.");
  }
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${MAILER_API_KEY}`,
  };
}

async function callMailer(path, payload, method = "POST") {
  const response = await fetch(`${MAILER_BASE_URL}${path}`, {
    method,
    headers: getAuthHeaders(),
    body: payload ? JSON.stringify(payload) : undefined,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.message || `Mailer request failed (${response.status})`;
    throw new Error(message);
  }

  return data;
}

async function generateOtp(email, options = {}) {
  const otpLength = Number(options.otpLength || process.env.OTP_LENGTH || 6);
  const expiresInMinutes = Number(options.expiresInMinutes || process.env.OTP_EXPIRES_MINUTES || 10);
  const mixedWithLetters = Boolean(options.mixedWithLetters ?? false);

  return callMailer("/developer/otp/generate", {
    email,
    otp_length: otpLength,
    mixed_with_letters: mixedWithLetters,
    expires_in_minutes: expiresInMinutes,
  });
}

async function verifyOtp(email, otp) {
  return callMailer("/developer/otp/verify", {
    email,
    otp: String(otp || "").trim(),
  });
}

async function sendTransactionalEmail({ toEmail, subject, htmlBody, textBody }) {
  return callMailer("/developer/emails/send", {
    to_email: toEmail,
    subject,
    htmlbody: htmlBody,
    textbody: textBody,
  });
}

async function pingMailer() {
  return callMailer("/developer/emails?page=1&limit=1", undefined, "GET");
}

module.exports = {
  generateOtp,
  verifyOtp,
  sendTransactionalEmail,
  pingMailer,
  isMailerConfigured,
};
