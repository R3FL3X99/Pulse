import { apiFetch } from "./http";

export async function fetchFollows(token) {
  const result = await apiFetch("/follows", { token });
  return result.follows || [];
}

export async function followUser(payload, token) {
  return apiFetch("/follows", {
    method: "POST",
    body: payload,
    token,
  });
}

export async function unfollowUser(userId, token) {
  return apiFetch(`/follows/${userId}`, {
    method: "DELETE",
    token,
  });
}
