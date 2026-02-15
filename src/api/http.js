import { API_BASE_URL } from "./config";

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableNetworkError(error) {
  // "Failed to fetch" (CORS, offline, DNS, mixed content) usually comes through as TypeError in browsers.
  if (!error) return false;
  if (error.name === "AbortError") return true;
  return error instanceof TypeError;
}

async function fetchWithTimeout(url, options = {}, { timeoutMs = 25000 } = {}) {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

async function parsePayload(response) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json().catch(() => ({}));
  }
  return response.text().catch(() => "");
}

function buildErrorMessage({ response, payload, fallbackPrefix }) {
  if (!response) return fallbackPrefix;

  if (payload && typeof payload === "object" && payload.message) {
    return String(payload.message);
  }
  if (typeof payload === "string" && payload.trim()) {
    return payload.trim().slice(0, 200);
  }
  return `${fallbackPrefix} (${response.status})`;
}

export async function apiFetch(path, { method = "GET", body, token } = {}) {
  const headers = {
    "Content-Type": "application/json",
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const url = `${API_BASE_URL}${path}`;
  const options = {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  };

  let lastError = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const response = await fetchWithTimeout(url, options, { timeoutMs: 25000 });
      const payload = await parsePayload(response);
      if (!response.ok) {
        throw new Error(buildErrorMessage({ response, payload, fallbackPrefix: "Request failed" }));
      }
      return payload;
    } catch (error) {
      lastError = error;
      if (attempt === 0 && isRetryableNetworkError(error)) {
        await sleep(700);
        continue;
      }
      break;
    }
  }

  if (lastError?.name === "AbortError") {
    throw new Error("Request timed out. If the server is waking up, try again.");
  }
  if (lastError instanceof TypeError) {
    throw new Error("Network error (Failed to fetch). Check your internet, API URL, and backend CORS settings.");
  }
  throw lastError || new Error("Request failed.");
}
