import { apiFetch } from "./http";

export async function fetchConversations(token) {
  const result = await apiFetch("/messages/conversations", { token });
  return result.conversations || [];
}

export async function fetchConversationMessages(conversationId, token) {
  const result = await apiFetch(`/messages/${conversationId}`, { token });
  return result.messages || [];
}

export async function sendMessage(payload, token) {
  return apiFetch("/messages", {
    method: "POST",
    body: payload,
    token,
  });
}

export async function setConversationMuted(conversationId, muted, token) {
  return apiFetch(`/messages/${conversationId}/mute`, {
    method: "PATCH",
    body: { muted },
    token,
  });
}

export async function setConversationPinned(conversationId, pinned, token) {
  return apiFetch(`/messages/${conversationId}/pin`, {
    method: "PATCH",
    body: { pinned },
    token,
  });
}

export async function setConversationArchived(conversationId, archived, token) {
  return apiFetch(`/messages/${conversationId}/archive`, {
    method: "PATCH",
    body: { archived },
    token,
  });
}

export async function markConversationRead(conversationId, token) {
  return apiFetch(`/messages/${conversationId}/read`, {
    method: "POST",
    token,
  });
}

export async function deleteConversation(conversationId, token) {
  return apiFetch(`/messages/${conversationId}`, {
    method: "DELETE",
    token,
  });
}

export async function searchMessageUsers(query, token) {
  const encoded = encodeURIComponent(String(query || "").trim());
  const result = await apiFetch(`/messages/users?query=${encoded}`, { token });
  return result.users || [];
}
