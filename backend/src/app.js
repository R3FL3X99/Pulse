require("dotenv").config();
const express = require("express");
const cors = require("cors");
const crypto = require("crypto");
const authRoutes = require("./routes/auth");
const postRoutes = require("./routes/posts");
const uploadRoutes = require("./routes/uploads");
const storyRoutes = require("./routes/stories");
const blockRoutes = require("./routes/blocks");
const followRoutes = require("./routes/follows");
const messageRoutes = require("./routes/messages");
const userRoutes = require("./routes/users");
const { ensureSchema } = require("./config/ensureSchema");
const { runHealthChecks } = require("./services/health");
const { log, serializeError } = require("./utils/logger");

const app = express();

function parseAllowedOrigins() {
  const raw = process.env.CLIENT_URLS || process.env.CLIENT_URL || "";
  const parsed = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  // Local dev defaults.
  const defaults = ["http://localhost:5173", "http://127.0.0.1:5173"];
  defaults.forEach((origin) => {
    if (!parsed.includes(origin)) parsed.push(origin);
  });

  return parsed;
}

const allowedOrigins = parseAllowedOrigins();
function corsOrigin(origin, callback) {
  if (!origin) return callback(null, true);
  if (allowedOrigins.includes(origin)) return callback(null, true);
  if (origin.endsWith(".vercel.app")) return callback(null, true);
  return callback(new Error("Not allowed by CORS"));
}

app.use((req, _res, next) => {
  req.requestId = crypto.randomUUID();
  next();
});

app.use((req, res, next) => {
  const startedAt = Date.now();
  log("info", "request.start", {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    ip: req.headers["x-forwarded-for"] || req.ip,
  });
  res.on("finish", () => {
    log("info", "request.finish", {
      requestId: req.requestId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: Date.now() - startedAt,
    });
  });
  next();
});

app.use(
  cors({
    origin: corsOrigin,
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  }),
);
app.use(express.json());

let schemaInitDone = false;
let schemaInitError = null;
const schemaReady = ensureSchema()
  .then(() => {
    schemaInitDone = true;
    schemaInitError = null;
  })
  .catch((error) => {
    schemaInitDone = true;
    schemaInitError = error;
    log("error", "schema.sync.failed", { error: serializeError(error) });
  });

app.use(async (_req, res, next) => {
  if (!schemaInitDone) {
    await schemaReady;
  }
  if (schemaInitError) {
    return res.status(503).json({
      message: "Database unavailable. Check DB_HOST/DB_PORT/DB_NAME and redeploy.",
      code: schemaInitError.code || "",
    });
  }
  return next();
});

app.get("/api/health", async (_req, res) => {
  const health = await runHealthChecks();
  return res.status(health.status === "error" ? 503 : 200).json(health);
});

app.get("/api/ready", async (_req, res) => {
  const health = await runHealthChecks();
  const allReady = health.checks.every((check) => check.status === "ok");
  return res.status(allReady ? 200 : 503).json({
    ready: allReady,
    status: health.status,
    checks: health.checks,
  });
});

app.use("/api/auth", authRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/stories", storyRoutes);
app.use("/api/blocks", blockRoutes);
app.use("/api/follows", followRoutes);
app.use("/api/messages", messageRoutes);
app.use("/api/users", userRoutes);

app.use((req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
});

app.use((error, req, res, _next) => {
  log("error", "request.unhandled_error", {
    requestId: req.requestId,
    method: req.method,
    path: req.originalUrl,
    error: serializeError(error),
  });
  return res.status(500).json({ message: "Internal server error." });
});

module.exports = app;
