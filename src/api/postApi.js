import { apiFetch } from "./http";

const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export async function fetchFeed(token, tab = "for-you") {
  const safeTab = tab === "following" ? "following" : "for-you";
  const result = await apiFetch(`/posts/feed?tab=${encodeURIComponent(safeTab)}`, { token });
  return result.posts || [];
}

export async function uploadMedia(file, token) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/uploads`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
    },
    body: formData,
  });

  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.message || `Upload failed: ${response.status}`);
  }

  return payload;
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
