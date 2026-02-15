function normalizeBaseUrl(rawValue, fallback) {
  const raw = String(rawValue || fallback || "").trim();
  if (!raw) return "";
  return raw.replace(/\/+$/, "");
}

function ensureApiSuffix(baseUrl) {
  const trimmed = String(baseUrl || "").replace(/\/+$/, "");
  if (!trimmed) return trimmed;
  if (/\/api$/i.test(trimmed)) return trimmed;
  return `${trimmed}/api`;
}

const RAW_API_URL = normalizeBaseUrl(import.meta.env.VITE_API_URL, "http://localhost:5000");
export const API_BASE_URL = ensureApiSuffix(RAW_API_URL);
export const SOCKET_URL = API_BASE_URL.replace(/\/api$/i, "");

