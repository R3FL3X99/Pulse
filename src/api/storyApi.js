import { apiFetch } from "./http";

export async function fetchStories(token) {
  const result = await apiFetch("/stories", { token });
  return result.stories || [];
}

export async function createStory(payload, token) {
  return apiFetch("/stories", {
    method: "POST",
    body: payload,
    token,
  });
}

export async function markStorySeen(storyId, token) {
  return apiFetch(`/stories/${storyId}/seen`, {
    method: "POST",
    token,
  });
}
