import { apiFetch } from "./http";

export async function fetchUserSuggestions(token, limit = 10) {
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 10));
  const result = await apiFetch(`/users/suggestions?limit=${encodeURIComponent(safeLimit)}`, { token });
  return result.users || [];
}

