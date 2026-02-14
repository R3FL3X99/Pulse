const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const crypto = require("crypto");
const { pool } = require("../config/db");
const { authRequired } = require("../middleware/auth");
const { sendTransactionalEmail } = require("../services/mailer");

const router = express.Router();
const RESET_OTP_LENGTH = Number(process.env.RESET_OTP_LENGTH || process.env.OTP_LENGTH || 6);
const RESET_OTP_EXPIRES_MINUTES = Number(process.env.RESET_OTP_EXPIRES_MINUTES || 10);
const RESET_OTP_MAX_ATTEMPTS = Number(process.env.RESET_OTP_MAX_ATTEMPTS || 5);
const RESET_OTP_RATE_LIMIT_SECONDS = Number(process.env.RESET_OTP_RATE_LIMIT_SECONDS || 60);
const RESET_OTP_HOURLY_LIMIT = Number(process.env.RESET_OTP_HOURLY_LIMIT || 5);
const RESET_OTP_SECRET = process.env.RESET_OTP_SECRET || process.env.JWT_SECRET || "pulse-reset-secret";
const EMAIL_VERIFY_OTP_LENGTH = Number(process.env.EMAIL_VERIFY_OTP_LENGTH || process.env.OTP_LENGTH || 6);
const EMAIL_VERIFY_OTP_EXPIRES_MINUTES = Number(process.env.EMAIL_VERIFY_OTP_EXPIRES_MINUTES || 10);
const EMAIL_VERIFY_OTP_MAX_ATTEMPTS = Number(process.env.EMAIL_VERIFY_OTP_MAX_ATTEMPTS || 5);
const EMAIL_VERIFY_OTP_RATE_LIMIT_SECONDS = Number(process.env.EMAIL_VERIFY_OTP_RATE_LIMIT_SECONDS || 60);
const EMAIL_VERIFY_OTP_SECRET = process.env.EMAIL_VERIFY_OTP_SECRET || RESET_OTP_SECRET;
const FORGOT_PASSWORD_GENERIC_MESSAGE = "If that email is linked to an account, we sent a reset code.";
const LOGIN_MAX_FAILED_ATTEMPTS = Number(process.env.LOGIN_MAX_FAILED_ATTEMPTS || 5);
const LOGIN_LOCK_MINUTES = Number(process.env.LOGIN_LOCK_MINUTES || 15);
const LOGIN_IP_RATE_LIMIT = Number(process.env.LOGIN_IP_RATE_LIMIT || 30);
const LOGIN_IP_RATE_WINDOW_MINUTES = Number(process.env.LOGIN_IP_RATE_WINDOW_MINUTES || 15);
const RESET_IP_RATE_LIMIT = Number(process.env.RESET_IP_RATE_LIMIT || 15);
const RESET_IP_RATE_WINDOW_MINUTES = Number(process.env.RESET_IP_RATE_WINDOW_MINUTES || 15);
const inMemoryRateBuckets = new Map();

function buildToken(user) {
  return jwt.sign(
    {
      id: user.id,
      username: user.username,
      email: user.email,
    },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" },
  );
}

function mapUserRow(row) {
  return {
    id: row.id,
    name: row.name,
    username: row.username,
    email: row.email,
    avatar: row.avatar,
    bio: row.bio || "",
    emailVerified: Boolean(row.email_verified),
    age: row.age ?? null,
    location: row.location || "",
    website: row.website || "",
  };
}

function getClientIp(req) {
  const forwarded = String(req.headers["x-forwarded-for"] || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)[0];
  return forwarded || req.ip || req.socket?.remoteAddress || "unknown";
}

function checkRateLimit(scope, key, limit, windowMs) {
  const bucketKey = `${scope}:${key}`;
  const now = Date.now();
  const current = inMemoryRateBuckets.get(bucketKey);
  if (!current || now >= current.resetAt) {
    inMemoryRateBuckets.set(bucketKey, {
      count: 1,
      resetAt: now + windowMs,
    });
    return { blocked: false, retryAfterSeconds: 0 };
  }

  if (current.count >= limit) {
    return {
      blocked: true,
      retryAfterSeconds: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
    };
  }

  current.count += 1;
  inMemoryRateBuckets.set(bucketKey, current);
  return { blocked: false, retryAfterSeconds: 0 };
}

function validatePasswordPolicy(password) {
  const safePassword = String(password || "");
  if (safePassword.length < 8) {
    return "Password must be at least 8 characters.";
  }
  if (!/[A-Z]/.test(safePassword)) {
    return "Password must include at least one uppercase letter.";
  }
  if (!/[a-z]/.test(safePassword)) {
    return "Password must include at least one lowercase letter.";
  }
  if (!/[0-9]/.test(safePassword)) {
    return "Password must include at least one number.";
  }
  return "";
}

function generateNumericOtp(length) {
  const max = 10 ** Math.max(1, Math.min(10, Number(length) || 6));
  const value = crypto.randomInt(0, max);
  return String(value).padStart(Math.max(1, Math.min(10, Number(length) || 6)), "0");
}

function hashResetOtp(email, otp) {
  return crypto.createHmac("sha256", RESET_OTP_SECRET).update(`${email}:${otp}`).digest("hex");
}

function hashEmailVerifyOtp(email, otp) {
  return crypto.createHmac("sha256", EMAIL_VERIFY_OTP_SECRET).update(`${email}:${otp}`).digest("hex");
}

function buildResetEmailTemplate({ otp, expiresInMinutes }) {
  return {
    subject: "Pulse password reset code",
    text: [
      "Pulse password reset request",
      "",
      `Your reset code is: ${otp}`,
      `This code expires in ${expiresInMinutes} minutes.`,
      "",
      "If this wasn't you, you can ignore this email and keep your account secure.",
    ].join("\n"),
    html: `
      <div style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#111827">
        <h2 style="margin:0 0 12px">Pulse password reset</h2>
        <p style="margin:0 0 10px">Use this code to reset your password:</p>
        <p style="font-size:24px;font-weight:700;letter-spacing:4px;margin:0 0 12px">${otp}</p>
        <p style="margin:0 0 8px">This code expires in ${expiresInMinutes} minutes.</p>
        <p style="margin:0;color:#4b5563">If this wasn't you, you can safely ignore this email.</p>
      </div>
    `,
  };
}

function buildEmailVerifyTemplate({ otp, expiresInMinutes }) {
  return {
    subject: "Your Pulse OTP code",
    text: [
      "Pulse email verification",
      "",
      `Your Pulse OTP is: ${otp}`,
      `This code expires in ${expiresInMinutes} minutes.`,
      "",
      "If this wasn't you, please ignore this message.",
    ].join("\n"),
    html: `
      <div style="font-family:Arial,Helvetica,sans-serif;line-height:1.5;color:#111827">
        <h2 style="margin:0 0 12px">Pulse email verification</h2>
        <p style="margin:0 0 10px">Your Pulse OTP code is:</p>
        <p style="font-size:24px;font-weight:700;letter-spacing:4px;margin:0 0 12px">${otp}</p>
        <p style="margin:0 0 8px">This code expires in ${expiresInMinutes} minutes.</p>
        <p style="margin:0;color:#4b5563">If this wasn't you, you can ignore this email.</p>
      </div>
    `,
  };
}

async function getActiveResetRecord(email) {
  const [rows] = await pool.query(
    `SELECT id, email, otp_hash, attempts, expires_at, consumed, consumed_at
     FROM password_reset_otps
     WHERE email = ? AND consumed = 0
     ORDER BY id DESC
     LIMIT 1`,
    [email],
  );
  return rows[0] || null;
}

async function getActiveEmailVerifyRecord(email) {
  const [rows] = await pool.query(
    `SELECT id, otp_hash, attempts, expires_at, consumed
     FROM email_verification_otps
     WHERE email = ? AND consumed = 0
     ORDER BY id DESC
     LIMIT 1`,
    [email],
  );
  return rows[0] || null;
}

async function createAndSendEmailVerifyOtp(connection, userId, email) {
  await connection.query(
    "UPDATE email_verification_otps SET consumed = 1, consumed_at = NOW() WHERE email = ? AND consumed = 0",
    [email],
  );
  const otp = generateNumericOtp(EMAIL_VERIFY_OTP_LENGTH);
  const otpHash = hashEmailVerifyOtp(email, otp);
  await connection.query(
    `INSERT INTO email_verification_otps (user_id, email, otp_hash, expires_at, attempts, consumed)
     VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), 0, 0)`,
    [userId, email, otpHash, EMAIL_VERIFY_OTP_EXPIRES_MINUTES],
  );

  const template = buildEmailVerifyTemplate({
    otp,
    expiresInMinutes: EMAIL_VERIFY_OTP_EXPIRES_MINUTES,
  });
  await sendTransactionalEmail({
    toEmail: email,
    subject: template.subject,
    htmlBody: template.html,
    textBody: template.text,
  });
}

router.post("/register", async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password) {
    return res.status(400).json({ message: "Name, email, and password are required." });
  }

  const safeEmail = String(email).trim().toLowerCase();

  try {
    const [existing] = await pool.query("SELECT id FROM users WHERE email = ? LIMIT 1", [safeEmail]);
    if (existing.length) {
      return res.status(409).json({ message: "This email is already linked to an account." });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const usernameBase = email.split("@")[0].replace(/[^a-z0-9_]/gi, "").toLowerCase() || "user";
    const username = `@${usernameBase}`;
    const avatar = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("") || "US";

    const [insertResult] = await pool.query(
      "INSERT INTO users (name, username, email, password_hash, avatar, bio, email_verified) VALUES (?, ?, ?, ?, ?, ?, 0)",
      [name.trim(), username, safeEmail, passwordHash, avatar, "New on Pulse."],
    );

    try {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();
        await createAndSendEmailVerifyOtp(connection, insertResult.insertId, safeEmail);
        await connection.commit();
      } catch (innerError) {
        await connection.rollback();
        throw innerError;
      } finally {
        connection.release();
      }
    } catch (mailerError) {
      await pool.query("DELETE FROM users WHERE id = ?", [insertResult.insertId]);
      return res.status(500).json({ message: `Could not send verification code. ${mailerError.message}` });
    }

    return res.status(201).json({
      message: "Account created. Please verify your email with the OTP sent.",
      email: safeEmail,
      requiresEmailVerification: true,
    });
  } catch (error) {
    return res.status(500).json({ message: "Registration failed.", error: error.message });
  }
});

router.post("/login", async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ message: "Email and password are required." });
  }

  const safeEmail = String(email).trim().toLowerCase();
  const clientIp = getClientIp(req);
  const ipLimit = checkRateLimit(
    "login:ip",
    clientIp,
    LOGIN_IP_RATE_LIMIT,
    LOGIN_IP_RATE_WINDOW_MINUTES * 60 * 1000,
  );
  if (ipLimit.blocked) {
    return res.status(429).json({
      message: `Too many login attempts. Try again in ${ipLimit.retryAfterSeconds}s.`,
    });
  }

  const emailIpLimit = checkRateLimit(
    "login:email-ip",
    `${safeEmail}:${clientIp}`,
    Math.max(5, Math.floor(LOGIN_IP_RATE_LIMIT / 2)),
    LOGIN_IP_RATE_WINDOW_MINUTES * 60 * 1000,
  );
  if (emailIpLimit.blocked) {
    return res.status(429).json({
      message: `Too many login attempts for this account. Try again in ${emailIpLimit.retryAfterSeconds}s.`,
    });
  }

  try {
    const [rows] = await pool.query(
      `SELECT id, name, username, email, password_hash, avatar, bio, email_verified, age, location, website,
              failed_login_attempts, locked_until
       FROM users WHERE email = ? LIMIT 1`,
      [safeEmail],
    );

    if (!rows.length) {
      return res.status(401).json({ message: "Invalid email or password." });
    }

    const userRow = rows[0];
    if (userRow.locked_until && new Date(userRow.locked_until).getTime() > Date.now()) {
      const retryAfterSeconds = Math.ceil((new Date(userRow.locked_until).getTime() - Date.now()) / 1000);
      return res.status(429).json({
        message: `Account is temporarily locked. Try again in ${Math.max(1, retryAfterSeconds)}s.`,
      });
    }

    const valid = await bcrypt.compare(password, userRow.password_hash);
    if (!valid) {
      const nextAttempts = Number(userRow.failed_login_attempts || 0) + 1;
      if (nextAttempts >= LOGIN_MAX_FAILED_ATTEMPTS) {
        await pool.query(
          "UPDATE users SET failed_login_attempts = ?, locked_until = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE id = ?",
          [nextAttempts, LOGIN_LOCK_MINUTES, userRow.id],
        );
        return res.status(429).json({
          message: `Too many failed logins. Account locked for ${LOGIN_LOCK_MINUTES} minutes.`,
        });
      }

      await pool.query("UPDATE users SET failed_login_attempts = ?, locked_until = NULL WHERE id = ?", [
        nextAttempts,
        userRow.id,
      ]);
      return res.status(401).json({ message: "Invalid email or password." });
    }
    if (!userRow.email_verified) {
      return res.status(403).json({
        message: "Please verify your email first.",
        requiresEmailVerification: true,
        email: userRow.email,
      });
    }

    await pool.query("UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?", [userRow.id]);

    const user = mapUserRow(userRow);

    const token = buildToken(user);
    return res.json({ token, user });
  } catch (error) {
    return res.status(500).json({ message: "Login failed.", error: error.message });
  }
});

router.get("/me", authRequired, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, name, username, email, avatar, bio, email_verified, age, location, website FROM users WHERE id = ? LIMIT 1",
      [req.user.id],
    );
    if (!rows.length) {
      return res.status(404).json({ message: "User not found." });
    }

    return res.json({ user: mapUserRow(rows[0]) });
  } catch (error) {
    return res.status(500).json({ message: "Could not load profile.", error: error.message });
  }
});

router.patch("/profile", authRequired, async (req, res) => {
  const { name, username, bio, avatar, age, location, website } = req.body;

  const safeName = String(name || "").trim();
  const safeUsernameRaw = String(username || "").trim();
  const safeUsername = safeUsernameRaw
    ? (safeUsernameRaw.startsWith("@") ? safeUsernameRaw : `@${safeUsernameRaw}`)
    : "";
  const safeBio = String(bio || "").trim();
  const safeAvatar = String(avatar || "").trim();
  const safeLocation = String(location || "").trim();
  const safeWebsite = String(website || "").trim();
  const safeAge = age === null || age === "" || age === undefined ? null : Number(age);

  if (!safeName || !safeUsername) {
    return res.status(400).json({ message: "Name and username are required." });
  }
  if (safeUsername.length > 80) {
    return res.status(400).json({ message: "Username is too long." });
  }
  if (safeBio.length > 255) {
    return res.status(400).json({ message: "Bio is too long (max 255 chars)." });
  }
  if (!Number.isFinite(safeAge) && safeAge !== null) {
    return res.status(400).json({ message: "Age must be a valid number." });
  }

  try {
    const [existingUsername] = await pool.query(
      "SELECT id FROM users WHERE username = ? AND id <> ? LIMIT 1",
      [safeUsername, req.user.id],
    );
    if (existingUsername.length) {
      return res.status(409).json({ message: "Username is already taken." });
    }

    await pool.query(
      `UPDATE users
       SET name = ?, username = ?, bio = ?, avatar = ?, age = ?, location = ?, website = ?
       WHERE id = ?`,
      [safeName, safeUsername, safeBio, safeAvatar, safeAge, safeLocation, safeWebsite, req.user.id],
    );

    const [rows] = await pool.query(
      "SELECT id, name, username, email, avatar, bio, email_verified, age, location, website FROM users WHERE id = ? LIMIT 1",
      [req.user.id],
    );
    if (!rows.length) {
      return res.status(404).json({ message: "User not found after update." });
    }

    return res.json({ user: mapUserRow(rows[0]) });
  } catch (error) {
    return res.status(500).json({ message: "Could not update profile.", error: error.message });
  }
});

router.post("/verify-email", async (req, res) => {
  const { email, otp } = req.body || {};
  const safeEmail = String(email || "").trim().toLowerCase();
  const safeOtp = String(otp || "").trim();

  if (!safeEmail || !safeOtp) {
    return res.status(400).json({ message: "Email and OTP are required." });
  }

  try {
    const [rows] = await pool.query(
      "SELECT id, name, username, email, avatar, bio, email_verified, age, location, website FROM users WHERE email = ? LIMIT 1",
      [safeEmail],
    );
    if (!rows.length) {
      return res.status(404).json({ message: "Account not found for this email." });
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      const [lockedRows] = await connection.query(
        "SELECT id, name, username, email, avatar, bio, email_verified, age, location, website FROM users WHERE email = ? LIMIT 1 FOR UPDATE",
        [safeEmail],
      );
      if (!lockedRows.length) {
        await connection.rollback();
        return res.status(404).json({ message: "Account not found for this email." });
      }

      const record = await getActiveEmailVerifyRecord(safeEmail);
      if (!record) {
        await connection.rollback();
        return res.status(400).json({ message: "Invalid or expired OTP." });
      }
      if (new Date(record.expires_at).getTime() <= Date.now()) {
        await connection.query("UPDATE email_verification_otps SET consumed = 1, consumed_at = NOW() WHERE id = ?", [record.id]);
        await connection.commit();
        return res.status(400).json({ message: "OTP expired. Request a new code." });
      }
      if (Number(record.attempts) >= EMAIL_VERIFY_OTP_MAX_ATTEMPTS) {
        await connection.query("UPDATE email_verification_otps SET consumed = 1, consumed_at = NOW() WHERE id = ?", [record.id]);
        await connection.commit();
        return res.status(429).json({ message: "Too many attempts. Request a new OTP." });
      }

      const isValid = hashEmailVerifyOtp(safeEmail, safeOtp) === record.otp_hash;
      if (!isValid) {
        await connection.query("UPDATE email_verification_otps SET attempts = attempts + 1 WHERE id = ?", [record.id]);
        await connection.commit();
        return res.status(400).json({ message: "Invalid or expired OTP." });
      }

      await connection.query("UPDATE users SET email_verified = 1 WHERE email = ?", [safeEmail]);
      await connection.query("UPDATE email_verification_otps SET consumed = 1, consumed_at = NOW() WHERE id = ?", [record.id]);
      await connection.commit();

      const user = mapUserRow(lockedRows[0]);
      user.emailVerified = true;
      const token = buildToken(user);
      return res.json({
        message: "Email verified successfully.",
        token,
        user,
      });
    } catch (innerError) {
      await connection.rollback();
      return res.status(500).json({ message: "Could not verify email OTP.", error: innerError.message });
    } finally {
      connection.release();
    }
  } catch (error) {
    return res.status(500).json({ message: error.message || "Could not verify email OTP." });
  }
});

router.post("/resend-otp", async (req, res) => {
  const { email } = req.body || {};
  const safeEmail = String(email || "").trim().toLowerCase();
  if (!safeEmail) {
    return res.status(400).json({ message: "Email is required." });
  }

  try {
    const [rows] = await pool.query("SELECT id, email_verified FROM users WHERE email = ? LIMIT 1", [safeEmail]);
    if (!rows.length) {
      return res.status(404).json({ message: "Account not found for this email." });
    }
    if (rows[0].email_verified) {
      return res.status(400).json({ message: "This email is already verified." });
    }

    const [latestOtpRows] = await pool.query(
      `SELECT created_at
       FROM email_verification_otps
       WHERE email = ?
       ORDER BY id DESC
       LIMIT 1`,
      [safeEmail],
    );
    if (latestOtpRows.length) {
      const elapsedSeconds = (Date.now() - new Date(latestOtpRows[0].created_at).getTime()) / 1000;
      if (elapsedSeconds < EMAIL_VERIFY_OTP_RATE_LIMIT_SECONDS) {
        return res.status(429).json({
          message: `Please wait ${Math.max(1, Math.ceil(EMAIL_VERIFY_OTP_RATE_LIMIT_SECONDS - elapsedSeconds))}s before requesting a new code.`,
        });
      }
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();
      await createAndSendEmailVerifyOtp(connection, rows[0].id, safeEmail);
      await connection.commit();
    } catch (innerError) {
      await connection.rollback();
      throw innerError;
    } finally {
      connection.release();
    }
    return res.json({ message: "A new verification code has been sent." });
  } catch (error) {
    return res.status(500).json({ message: error.message || "Could not resend OTP." });
  }
});

router.post("/forgot-password", async (req, res) => {
  const { email } = req.body || {};
  const safeEmail = String(email || "").trim().toLowerCase();
  if (!safeEmail) {
    return res.status(400).json({ message: "Email is required." });
  }

  const clientIp = getClientIp(req);
  const ipLimit = checkRateLimit(
    "forgot-password:ip",
    clientIp,
    RESET_IP_RATE_LIMIT,
    RESET_IP_RATE_WINDOW_MINUTES * 60 * 1000,
  );
  if (ipLimit.blocked) {
    return res.status(429).json({
      message: `Too many reset requests. Try again in ${ipLimit.retryAfterSeconds}s.`,
    });
  }

  try {
    const [rows] = await pool.query("SELECT id FROM users WHERE email = ? LIMIT 1", [safeEmail]);
    if (!rows.length) {
      return res.json({ message: FORGOT_PASSWORD_GENERIC_MESSAGE });
    }

    const userId = rows[0].id;
    const [latestRows] = await pool.query(
      `SELECT id, created_at
       FROM password_reset_otps
       WHERE email = ?
       ORDER BY id DESC
       LIMIT 1`,
      [safeEmail],
    );
    if (latestRows.length) {
      const latestCreatedAt = new Date(latestRows[0].created_at).getTime();
      const elapsedSeconds = (Date.now() - latestCreatedAt) / 1000;
      if (elapsedSeconds < RESET_OTP_RATE_LIMIT_SECONDS) {
        return res.json({ message: FORGOT_PASSWORD_GENERIC_MESSAGE });
      }
    }

    const [hourlyRows] = await pool.query(
      `SELECT COUNT(*) AS request_count
       FROM password_reset_otps
       WHERE email = ? AND created_at >= (NOW() - INTERVAL 1 HOUR)`,
      [safeEmail],
    );
    const requestCount = Number(hourlyRows[0]?.request_count || 0);
    if (requestCount >= RESET_OTP_HOURLY_LIMIT) {
      return res.json({ message: FORGOT_PASSWORD_GENERIC_MESSAGE });
    }

    await pool.query("UPDATE password_reset_otps SET consumed = 1, consumed_at = NOW() WHERE email = ? AND consumed = 0", [
      safeEmail,
    ]);

    const otp = generateNumericOtp(RESET_OTP_LENGTH);
    const otpHash = hashResetOtp(safeEmail, otp);
    await pool.query(
      `INSERT INTO password_reset_otps (user_id, email, otp_hash, expires_at, attempts, consumed)
       VALUES (?, ?, ?, DATE_ADD(NOW(), INTERVAL ? MINUTE), 0, 0)`,
      [userId, safeEmail, otpHash, RESET_OTP_EXPIRES_MINUTES],
    );

    const template = buildResetEmailTemplate({
      otp,
      expiresInMinutes: RESET_OTP_EXPIRES_MINUTES,
    });
    await sendTransactionalEmail({
      toEmail: safeEmail,
      subject: template.subject,
      htmlBody: template.html,
      textBody: template.text,
    });

    return res.json({ message: FORGOT_PASSWORD_GENERIC_MESSAGE });
  } catch {
    return res.json({ message: FORGOT_PASSWORD_GENERIC_MESSAGE });
  }
});

router.post("/verify-reset-otp", async (req, res) => {
  const { email, otp } = req.body || {};
  const safeEmail = String(email || "").trim().toLowerCase();
  const safeOtp = String(otp || "").trim();

  if (!safeEmail || !safeOtp) {
    return res.status(400).json({ message: "Email and reset code are required." });
  }

  const clientIp = getClientIp(req);
  const ipLimit = checkRateLimit(
    "verify-reset-otp:ip",
    clientIp,
    RESET_IP_RATE_LIMIT,
    RESET_IP_RATE_WINDOW_MINUTES * 60 * 1000,
  );
  if (ipLimit.blocked) {
    return res.status(429).json({
      message: `Too many verification attempts. Try again in ${ipLimit.retryAfterSeconds}s.`,
    });
  }

  try {
    const record = await getActiveResetRecord(safeEmail);
    if (!record) {
      return res.status(400).json({ message: "Invalid or expired reset code." });
    }

    if (new Date(record.expires_at).getTime() <= Date.now()) {
      await pool.query("UPDATE password_reset_otps SET consumed = 1, consumed_at = NOW() WHERE id = ?", [record.id]);
      return res.status(400).json({ message: "Reset code has expired. Request a new one." });
    }

    if (Number(record.attempts) >= RESET_OTP_MAX_ATTEMPTS) {
      await pool.query("UPDATE password_reset_otps SET consumed = 1, consumed_at = NOW() WHERE id = ?", [record.id]);
      return res.status(429).json({ message: "Too many attempts. Request a new reset code." });
    }

    const isValid = hashResetOtp(safeEmail, safeOtp) === record.otp_hash;
    if (!isValid) {
      await pool.query("UPDATE password_reset_otps SET attempts = attempts + 1 WHERE id = ?", [record.id]);
      return res.status(400).json({ message: "Invalid or expired reset code." });
    }

    return res.json({ message: "Reset code verified." });
  } catch (error) {
    return res.status(500).json({ message: "Could not verify reset code.", error: error.message });
  }
});

router.post("/reset-password", async (req, res) => {
  const { email, otp, newPassword } = req.body || {};
  const safeEmail = String(email || "").trim().toLowerCase();
  const safeOtp = String(otp || "").trim();
  const password = String(newPassword || "");

  if (!safeEmail || !safeOtp || !password) {
    return res.status(400).json({ message: "Email, reset code, and new password are required." });
  }

  const clientIp = getClientIp(req);
  const ipLimit = checkRateLimit(
    "reset-password:ip",
    clientIp,
    RESET_IP_RATE_LIMIT,
    RESET_IP_RATE_WINDOW_MINUTES * 60 * 1000,
  );
  if (ipLimit.blocked) {
    return res.status(429).json({
      message: `Too many reset attempts. Try again in ${ipLimit.retryAfterSeconds}s.`,
    });
  }

  const passwordPolicyError = validatePasswordPolicy(password);
  if (passwordPolicyError) {
    return res.status(400).json({ message: passwordPolicyError });
  }

  try {
    const [userRows] = await pool.query("SELECT id FROM users WHERE email = ? LIMIT 1", [safeEmail]);
    if (!userRows.length) {
      return res.status(400).json({ message: "Invalid or expired reset code." });
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [records] = await connection.query(
        `SELECT id, otp_hash, attempts, expires_at
         FROM password_reset_otps
         WHERE email = ? AND consumed = 0
         ORDER BY id DESC
         LIMIT 1
         FOR UPDATE`,
        [safeEmail],
      );
      const record = records[0];
      if (!record) {
        await connection.rollback();
        return res.status(400).json({ message: "Invalid or expired reset code." });
      }

      if (new Date(record.expires_at).getTime() <= Date.now()) {
        await connection.query("UPDATE password_reset_otps SET consumed = 1, consumed_at = NOW() WHERE id = ?", [record.id]);
        await connection.commit();
        return res.status(400).json({ message: "Reset code has expired. Request a new one." });
      }

      if (Number(record.attempts) >= RESET_OTP_MAX_ATTEMPTS) {
        await connection.query("UPDATE password_reset_otps SET consumed = 1, consumed_at = NOW() WHERE id = ?", [record.id]);
        await connection.commit();
        return res.status(429).json({ message: "Too many attempts. Request a new reset code." });
      }

      const isValid = hashResetOtp(safeEmail, safeOtp) === record.otp_hash;
      if (!isValid) {
        await connection.query("UPDATE password_reset_otps SET attempts = attempts + 1 WHERE id = ?", [record.id]);
        await connection.commit();
        return res.status(400).json({ message: "Invalid or expired reset code." });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      await connection.query(
        "UPDATE users SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL WHERE email = ?",
        [passwordHash, safeEmail],
      );
      await connection.query("UPDATE password_reset_otps SET consumed = 1, consumed_at = NOW() WHERE id = ?", [record.id]);
      await connection.commit();
      return res.json({ message: "Password reset successful. You can sign in now." });
    } catch (innerError) {
      await connection.rollback();
      return res.status(500).json({ message: "Could not reset password.", error: innerError.message });
    } finally {
      connection.release();
    }
  } catch (error) {
    return res.status(500).json({ message: "Could not reset password.", error: error.message });
  }
});

module.exports = router;
