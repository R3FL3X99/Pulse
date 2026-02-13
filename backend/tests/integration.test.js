const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const app = require("../src/app");
const { pool } = require("../src/config/db");
const { ensureSchema } = require("../src/config/ensureSchema");

let server;
let baseUrl;
let userA;
let userB;
const testSuffix = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;

function resetOtpHash(email, otp) {
  const secret = process.env.RESET_OTP_SECRET || process.env.JWT_SECRET || "pulse-reset-secret";
  return crypto.createHmac("sha256", secret).update(`${email}:${otp}`).digest("hex");
}

async function api(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };
  const response = await fetch(`${baseUrl}${path}`, {
    method: options.method || "GET",
    headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

async function createVerifiedUser({ name, username, email, password }) {
  const passwordHash = await bcrypt.hash(password, 10);
  const [result] = await pool.query(
    `INSERT INTO users
      (name, username, email, password_hash, avatar, bio, email_verified, failed_login_attempts, locked_until)
     VALUES (?, ?, ?, ?, ?, ?, 1, 0, NULL)`,
    [name, username, email, passwordHash, "TS", "Integration test user."],
  );
  return {
    id: result.insertId,
    name,
    username,
    email,
    password,
  };
}

async function login(email, password) {
  const response = await api("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
  return response;
}

test.before(async () => {
  await ensureSchema();
  await pool.query("DELETE FROM users WHERE email LIKE 'pulse_test_%@example.com'");

  userA = await createVerifiedUser({
    name: "Pulse Test A",
    username: `@pulse_test_a_${testSuffix}`,
    email: `pulse_test_a_${testSuffix}@example.com`,
    password: "Password1A",
  });
  userB = await createVerifiedUser({
    name: "Pulse Test B",
    username: `@pulse_test_b_${testSuffix}`,
    email: `pulse_test_b_${testSuffix}@example.com`,
    password: "Password1B",
  });

  server = http.createServer(app);
  await new Promise((resolve) => {
    server.listen(0, resolve);
  });
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await pool.query("DELETE FROM users WHERE email LIKE 'pulse_test_%@example.com'");
  await pool.end();
});

test("auth: user can login with verified account", async () => {
  const response = await login(userA.email, userA.password);
  assert.equal(response.status, 200);
  assert.ok(response.body.token);
  assert.equal(response.body.user.email, userA.email);
});

test("auth: forgot/verify/reset password flow works with secure OTP state", async () => {
  const forgotResponse = await api("/api/auth/forgot-password", {
    method: "POST",
    body: { email: userA.email },
  });
  assert.equal(forgotResponse.status, 200);
  assert.match(String(forgotResponse.body.message || ""), /If that email is linked to an account/i);

  await pool.query("DELETE FROM password_reset_otps WHERE email = ?", [userA.email]);
  const otp = "123456";
  await pool.query(
    `INSERT INTO password_reset_otps
      (user_id, email, otp_hash, attempts, expires_at, consumed)
     VALUES (?, ?, ?, 0, DATE_ADD(NOW(), INTERVAL 10 MINUTE), 0)`,
    [userA.id, userA.email, resetOtpHash(userA.email, otp)],
  );

  const verifyResponse = await api("/api/auth/verify-reset-otp", {
    method: "POST",
    body: { email: userA.email, otp },
  });
  assert.equal(verifyResponse.status, 200);

  const weakReset = await api("/api/auth/reset-password", {
    method: "POST",
    body: { email: userA.email, otp, newPassword: "short" },
  });
  assert.equal(weakReset.status, 400);

  const resetResponse = await api("/api/auth/reset-password", {
    method: "POST",
    body: { email: userA.email, otp, newPassword: "NewPassword1A" },
  });
  assert.equal(resetResponse.status, 200);

  const oldLogin = await login(userA.email, userA.password);
  assert.equal(oldLogin.status, 401);

  const newLogin = await login(userA.email, "NewPassword1A");
  assert.equal(newLogin.status, 200);
});

test("messages + blocks: blocked users cannot continue DM conversations", async () => {
  const loginA = await login(userA.email, "NewPassword1A");
  const tokenA = loginA.body.token;
  assert.ok(tokenA);

  const firstMessage = await api("/api/messages", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}` },
    body: { recipientId: userB.id, text: "Hello from integration test" },
  });
  assert.equal(firstMessage.status, 201);
  const conversationId = firstMessage.body?.data?.conversationId;
  assert.ok(conversationId);

  const blockResponse = await api("/api/blocks", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}` },
    body: { blockedUserId: userB.id },
  });
  assert.equal(blockResponse.status, 201);

  const blockedSend = await api("/api/messages", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}` },
    body: { conversationId, text: "This should not send" },
  });
  assert.equal(blockedSend.status, 403);
});
