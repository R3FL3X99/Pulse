import { apiFetch } from "./http";

function normalizeUsername(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return raw.startsWith("@") ? raw : `@${raw}`;
}

function resolvePayload(userRef) {
  if (userRef == null) {
    return {};
  }

  if (typeof userRef === "number" || /^\d+$/.test(String(userRef))) {
    return { blockedUserId: Number(userRef) };
  }

  if (typeof userRef === "string") {
    return { blockedUsername: normalizeUsername(userRef) };
  }

  const maybeId = Number(userRef.authorId ?? userRef.userId ?? userRef.id);
  if (Number.isFinite(maybeId) && maybeId > 0) {
    return { blockedUserId: maybeId };
  }

  const username = normalizeUsername(userRef.username);
  if (username) {
    return { blockedUsername: username };
  }

  return {};
}

export async function fetchBlocks(token) {
  const result = await apiFetch("/blocks", { token });
  return result.blocks || [];
}

export async function blockUser(userRef, token) {
  const payload = resolvePayload(userRef);
  return apiFetch("/blocks", {
    method: "POST",
    body: payload,
    token,
  });
}

export async function unblockUser(userRef, token) {
  const payload = resolvePayload(userRef);
  return apiFetch("/blocks", {
    method: "DELETE",
    body: payload,
    token,
  });
}
