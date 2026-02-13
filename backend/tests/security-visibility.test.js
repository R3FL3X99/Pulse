const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("http");
const bcrypt = require("bcryptjs");
const app = require("../src/app");
const { pool } = require("../src/config/db");
const { ensureSchema } = require("../src/config/ensureSchema");

let server;
let baseUrl;
let userA;
let userB;
const testSuffix = `${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
const LOGIN_MAX_FAILED_ATTEMPTS = Number(process.env.LOGIN_MAX_FAILED_ATTEMPTS || 5);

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
    [name, username, email, passwordHash, "TV", "Security test user."],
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
  return api("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });
}

test.before(async () => {
  await ensureSchema();
  await pool.query("DELETE FROM users WHERE email LIKE 'pulse_sv_%@example.com'");

  userA = await createVerifiedUser({
    name: "Pulse SV A",
    username: `@pulse_sv_a_${testSuffix}`,
    email: `pulse_sv_a_${testSuffix}@example.com`,
    password: "Password1A",
  });
  userB = await createVerifiedUser({
    name: "Pulse SV B",
    username: `@pulse_sv_b_${testSuffix}`,
    email: `pulse_sv_b_${testSuffix}@example.com`,
    password: "Password1B",
  });

  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await pool.query("DELETE FROM users WHERE email LIKE 'pulse_sv_%@example.com'");
  await pool.end();
});

test("auth security: account locks after repeated failed login attempts", async () => {
  for (let i = 0; i < LOGIN_MAX_FAILED_ATTEMPTS; i += 1) {
    const response = await login(userB.email, "WrongPassword123");
    if (i < LOGIN_MAX_FAILED_ATTEMPTS - 1) {
      assert.equal(response.status, 401);
    } else {
      assert.equal(response.status, 429);
      assert.match(String(response.body.message || ""), /locked|Too many failed logins/i);
    }
  }

  const lockedResponse = await login(userB.email, userB.password);
  assert.equal(lockedResponse.status, 429);

  await pool.query("UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?", [userB.id]);

  const unlockedResponse = await login(userB.email, userB.password);
  assert.equal(unlockedResponse.status, 200);
});

test("stories visibility: block filters both directions", async () => {
  const loginA = await login(userA.email, userA.password);
  const loginB = await login(userB.email, userB.password);
  const tokenA = loginA.body.token;
  const tokenB = loginB.body.token;
  assert.ok(tokenA);
  assert.ok(tokenB);

  const storyCreate = await api("/api/stories", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}` },
    body: { mediaType: "image", mediaUrl: "https://example.com/story-a-1.jpg" },
  });
  assert.equal(storyCreate.status, 201);

  const beforeBlockList = await api("/api/stories", {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  const beforeIds = new Set((beforeBlockList.body.stories || []).map((item) => item.id));
  assert.equal(beforeIds.has(storyCreate.body.id), true);

  const blockByViewer = await api("/api/blocks", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenB}` },
    body: { blockedUserId: userA.id },
  });
  assert.equal(blockByViewer.status, 201);

  const afterViewerBlockList = await api("/api/stories", {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  const afterViewerIds = new Set((afterViewerBlockList.body.stories || []).map((item) => item.id));
  assert.equal(afterViewerIds.has(storyCreate.body.id), false);

  const unblock = await api("/api/blocks", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${tokenB}` },
    body: { blockedUserId: userA.id },
  });
  assert.equal(unblock.status, 200);

  const blockByOwner = await api("/api/blocks", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}` },
    body: { blockedUserId: userB.id },
  });
  assert.equal(blockByOwner.status, 201);

  const afterOwnerBlockList = await api("/api/stories", {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  const afterOwnerIds = new Set((afterOwnerBlockList.body.stories || []).map((item) => item.id));
  assert.equal(afterOwnerIds.has(storyCreate.body.id), false);
});

test("feed visibility: block filters posts both directions", async () => {
  await pool.query("DELETE FROM user_blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)", [
    userA.id,
    userB.id,
    userB.id,
    userA.id,
  ]);

  const loginA = await login(userA.email, userA.password);
  const loginB = await login(userB.email, userB.password);
  const tokenA = loginA.body.token;
  const tokenB = loginB.body.token;
  assert.ok(tokenA);
  assert.ok(tokenB);

  const postCreate = await api("/api/posts", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}` },
    body: { content: "visibility-check-post", image: "" },
  });
  assert.equal(postCreate.status, 201);

  const feedBefore = await api("/api/posts/feed", {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  const hasBefore = (feedBefore.body.posts || []).some((post) => post.id === postCreate.body.id);
  assert.equal(hasBefore, true);

  const blockByViewer = await api("/api/blocks", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenB}` },
    body: { blockedUserId: userA.id },
  });
  assert.equal(blockByViewer.status, 201);

  const feedAfterViewerBlock = await api("/api/posts/feed", {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  const hasAfterViewerBlock = (feedAfterViewerBlock.body.posts || []).some((post) => post.id === postCreate.body.id);
  assert.equal(hasAfterViewerBlock, false);

  await api("/api/blocks", {
    method: "DELETE",
    headers: { Authorization: `Bearer ${tokenB}` },
    body: { blockedUserId: userA.id },
  });

  const blockByOwner = await api("/api/blocks", {
    method: "POST",
    headers: { Authorization: `Bearer ${tokenA}` },
    body: { blockedUserId: userB.id },
  });
  assert.equal(blockByOwner.status, 201);

  const feedAfterOwnerBlock = await api("/api/posts/feed", {
    headers: { Authorization: `Bearer ${tokenB}` },
  });
  const hasAfterOwnerBlock = (feedAfterOwnerBlock.body.posts || []).some((post) => post.id === postCreate.body.id);
  assert.equal(hasAfterOwnerBlock, false);
});
