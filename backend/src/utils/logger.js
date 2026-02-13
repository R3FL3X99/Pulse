const LEVEL_PRIORITY = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const LOG_LEVEL = String(process.env.LOG_LEVEL || "info").toLowerCase();
const minLevel = LEVEL_PRIORITY[LOG_LEVEL] || LEVEL_PRIORITY.info;

function canLog(level) {
  return (LEVEL_PRIORITY[level] || LEVEL_PRIORITY.info) >= minLevel;
}

function log(level, event, details = {}) {
  if (!canLog(level)) return;
  const payload = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...details,
  };
  // eslint-disable-next-line no-console
  console.log(JSON.stringify(payload));
}

function serializeError(error) {
  if (!error) return null;
  return {
    name: error.name,
    message: error.message,
    code: error.code || "",
  };
}

module.exports = {
  log,
  serializeError,
};
