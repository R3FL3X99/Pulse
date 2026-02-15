import { apiFetch } from "./http";
import { API_BASE_URL } from "./config";

async function parsePayload(response) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json().catch(() => ({}));
  }
  return response.text().catch(() => "");
}

async function warmBackend() {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    // Helps with Render cold starts before a big multipart upload.
    await fetch(`${API_BASE_URL}/ready`, { signal: controller.signal });
  } catch {
    // Ignore warmup failures; upload may still work.
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchFeed(token, tab = "for-you") {
  const safeTab = tab === "following" ? "following" : "for-you";
  const result = await apiFetch(`/posts/feed?tab=${encodeURIComponent(safeTab)}`, { token });
  return result.posts || [];
}

export async function uploadMedia(file, token) {
  await warmBackend();

  const formData = new FormData();
  formData.append("file", file);

  const url = `${API_BASE_URL}/uploads`;

  // Longer timeout for media uploads (mobile uplink + Render cold starts + Cloudinary).
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 180000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: formData,
      signal: controller.signal,
    });

    const payload = await parsePayload(response);
    if (!response.ok) {
      const message =
        payload && typeof payload === "object" && payload.message
          ? payload.message
          : typeof payload === "string" && payload.trim()
            ? payload.trim()
            : `Upload failed: ${response.status}`;
      throw new Error(message);
    }

    return payload;
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("Upload timed out. The server may be waking up, or the file is too large. Try again.");
    }
    if (error instanceof TypeError) {
      throw new Error("Network error (Failed to fetch) while uploading. Check API URL and backend CORS.");
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function createPost(payload, token) {
  return apiFetch("/posts", {
    method: "POST",
    body: payload,
    token,
  });
}

export async function createComment(postId, payload, token) {
  return apiFetch(`/posts/${postId}/comments`, {
    method: "POST",
    body: payload,
    token,
  });
}

export async function fetchPostComments(postId, token) {
  const result = await apiFetch(`/posts/${postId}/comments`, { token });
  const rows = result.comments || [];

  const commentsMap = new Map();
  rows.forEach((row) => {
    commentsMap.set(row.id, {
      id: row.id,
      username: row.username,
      avatar: row.avatar,
      text: row.content,
      createdAt: row.created_at,
      likes: row.likes_count || 0,
      likedByUser: false,
      edited: row.updated_at && row.updated_at !== row.created_at,
      parentCommentId: row.parent_comment_id,
      replies: [],
    });
  });

  const root = [];
  commentsMap.forEach((comment) => {
    if (comment.parentCommentId && commentsMap.has(comment.parentCommentId)) {
      commentsMap.get(comment.parentCommentId).replies.push(comment);
    } else {
      root.push(comment);
    }
  });

  return {
    commentsList: root,
    totalCount: rows.length,
  };
}
