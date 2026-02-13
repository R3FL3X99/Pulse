const { pool } = require("../config/db");
const { cloudinary } = require("../config/cloudinary");
const { pingMailer, isMailerConfigured } = require("./mailer");
const { serializeError } = require("../utils/logger");

function withTimeout(promise, timeoutMs) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      setTimeout(() => reject(new Error("Health check timeout")), timeoutMs);
    }),
  ]);
}

async function checkDatabase() {
  const startedAt = Date.now();
  try {
    await withTimeout(pool.query("SELECT 1"), 3000);
    return { name: "database", status: "ok", latencyMs: Date.now() - startedAt };
  } catch (error) {
    return {
      name: "database",
      status: "error",
      latencyMs: Date.now() - startedAt,
      error: serializeError(error),
    };
  }
}

async function checkMailer() {
  const startedAt = Date.now();
  try {
    if (!isMailerConfigured()) {
      return {
        name: "mailer",
        status: "degraded",
        latencyMs: Date.now() - startedAt,
        message: "Mailer API key is not configured.",
      };
    }
    await withTimeout(pingMailer(), 5000);
    return { name: "mailer", status: "ok", latencyMs: Date.now() - startedAt };
  } catch (error) {
    return {
      name: "mailer",
      status: "error",
      latencyMs: Date.now() - startedAt,
      error: serializeError(error),
    };
  }
}

async function checkCloudinary() {
  const startedAt = Date.now();
  try {
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
      return {
        name: "cloudinary",
        status: "degraded",
        latencyMs: Date.now() - startedAt,
        message: "Cloudinary credentials are not fully configured.",
      };
    }
    await withTimeout(cloudinary.api.ping(), 5000);
    return { name: "cloudinary", status: "ok", latencyMs: Date.now() - startedAt };
  } catch (error) {
    return {
      name: "cloudinary",
      status: "error",
      latencyMs: Date.now() - startedAt,
      error: serializeError(error),
    };
  }
}

async function runHealthChecks() {
  const startedAt = Date.now();
  const checks = await Promise.all([checkDatabase(), checkMailer(), checkCloudinary()]);
  const hasError = checks.some((item) => item.status === "error");
  const hasDegraded = checks.some((item) => item.status === "degraded");
  return {
    status: hasError ? "error" : hasDegraded ? "degraded" : "ok",
    uptimeSeconds: Math.floor(process.uptime()),
    durationMs: Date.now() - startedAt,
    checks,
  };
}

module.exports = {
  runHealthChecks,
};
