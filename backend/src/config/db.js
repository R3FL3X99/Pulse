const mysql = require("mysql2/promise");

function parseBoolean(value, defaultValue = false) {
  if (value === undefined || value === null || value === "") return defaultValue;
  return String(value).toLowerCase() === "true";
}

function normalizePem(value) {
  if (!value) return "";
  // Allow storing PEMs in env vars with \n escapes.
  return String(value).replace(/\\n/g, "\n");
}

const useSsl = parseBoolean(process.env.DB_SSL, false);
const rejectUnauthorized = String(process.env.DB_SSL_REJECT_UNAUTHORIZED || "").toLowerCase() !== "false";
const ca = normalizePem(process.env.DB_SSL_CA);
const ssl = useSsl ? { rejectUnauthorized, ...(ca ? { ca } : {}) } : undefined;

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  ssl,
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

module.exports = { pool };
