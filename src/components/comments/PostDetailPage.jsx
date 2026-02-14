import { useState } from "react";
import { PostCard } from "../PostCard";

export function PostDetailPage({
  post,
  currentUser,
  onBack,
  onToggleLike,
  onOpenPost,
  onOpenAuthorProfile,
  onShare,
  onToggleRepost,
  onToggleBookmark,
  isFollowing,
  onToggleFollow,
  canFollow,
  isBlocked,
  onToggleBlock,
  onAddComment,
  canComment = true,
  onToggleCommentLike,
  onReplyComment,
  onEditComment,
  onDeleteComment,
  onOpenUserProfile,
}) {
  const [newComment, setNewComment] = useState("");
  const [replyState, setReplyState] = useState({ parentId: null, value: "" });
  const [editState, setEditState] = useState({ commentId: null, parentId: null, value: "" });

  const submitNewComment = async () => {
    const text = newComment.trim();
    if (!canComment || !text) return;
    const created = await onAddComment(post.id, text);
    if (created) setNewComment("");
  };

  const submitReply = (parentId) => {
    const text = replyState.value.trim();
    if (!text) return;
    onReplyComment(post.id, parentId, text);
    setReplyState({ parentId: null, value: "" });
  };

  const submitEdit = () => {
    const text = editState.value.trim();
    if (!text) return;
    onEditComment(post.id, editState.commentId, text, editState.parentId);
    setEditState({ commentId: null, parentId: null, value: "" });
  };

  return (
    <section className="flex min-h-[calc(100vh-7rem)] flex-col">
      <div className="space-y-4 pb-[calc(env(safe-area-inset-bottom)+10rem)] md:pb-0">
        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <button
            onClick={onBack}
            className="rounded-lg border border-black/15 px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:border-black/40 hover:text-slate-900"
          >
            Back
          </button>
        </div>

        <PostCard
          post={post}
          onToggleLike={onToggleLike}
          onOpenComments={onOpenPost}
          onOpenAuthorProfile={onOpenAuthorProfile}
          onShare={onShare}
          onToggleRepost={onToggleRepost}
          onToggleBookmark={onToggleBookmark}
          onOpenPost={onOpenPost}
          isFollowing={isFollowing}
          onToggleFollow={onToggleFollow}
          canFollow={canFollow}
          isBlocked={isBlocked}
          onToggleBlock={onToggleBlock}
          canBlock={canFollow || isBlocked}
        />

        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500">All Comments</p>
          <div className="mt-3 space-y-3">
            {(post.commentsList || []).length ? (
              post.commentsList.map((comment) => (
                <CommentItem
                  key={comment.id}
                  comment={comment}
                  currentUser={currentUser}
                  replyState={replyState}
                  setReplyState={setReplyState}
                  editState={editState}
                  setEditState={setEditState}
                  onToggleCommentLike={(commentId) => onToggleCommentLike(post.id, commentId)}
                  onSubmitReply={submitReply}
                  onSubmitEdit={submitEdit}
                  onDeleteComment={(commentId) => onDeleteComment(post.id, commentId)}
                  onOpenUserProfile={onOpenUserProfile}
                  onToggleReplyLike={(parentId, replyId) => onToggleCommentLike(post.id, replyId, parentId)}
                  onEditReply={(replyId, parentId) => {
                    const reply = (comment.replies || []).find((item) => item.id === replyId);
                    if (!reply) return;
                    setEditState({ commentId: replyId, parentId, value: reply.text });
                  }}
                  onDeleteReply={(replyId, parentId) => onDeleteComment(post.id, replyId, parentId)}
                />
              ))
            ) : (
              <p className="text-sm text-slate-600">No comments yet. Be the first to comment.</p>
            )}
          </div>
        </div>
      </div>

      <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] z-30 border-t border-black/10 bg-white/95 px-4 py-3 shadow-[0_-12px_30px_-20px_rgba(0,0,0,0.35)] backdrop-blur md:static md:mt-4 md:rounded-2xl md:border md:shadow-none">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <AvatarBadge value={currentUser.avatar} name={currentUser.name} size="h-9 w-9 text-xs" />
          <input
            type="text"
            value={newComment}
            onChange={(event) => setNewComment(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") submitNewComment();
            }}
            placeholder="Add a comment..."
            disabled={!canComment}
            className="h-10 flex-1 rounded-xl border border-black/15 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-black/50 focus:ring-2 focus:ring-black/10 disabled:cursor-not-allowed disabled:bg-black/[0.03] disabled:text-slate-500"
          />
          <button
            onClick={submitNewComment}
            disabled={!canComment || !newComment.trim()}
            aria-label="Send comment"
            className="shrink-0 rounded-lg bg-black px-3 py-2 text-xs font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-black/20"
          >
            <SendIcon />
          </button>
        </div>
        {!canComment ? (
          <p className="mx-auto mt-2 max-w-3xl text-xs text-slate-600">You can’t comment on this post.</p>
        ) : null}
      </div>
    </section>
  );
}

function SendIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current" aria-hidden="true">
      <path d="M3.4 10.7l16.5-7.1c.7-.3 1.4.4 1.1 1.1L13.9 21.2c-.3.7-1.3.7-1.6 0l-2.8-6.1-6.1-2.8c-.7-.3-.7-1.3 0-1.6zm7 3.2l2 4.4 4.9-11.5-11.5 4.9 4.6 2.2z" />
    </svg>
  );
}

function CommentItem({
  comment,
  currentUser,
  replyState,
  setReplyState,
  editState,
  setEditState,
  onToggleCommentLike,
  onSubmitReply,
  onSubmitEdit,
  onDeleteComment,
  onToggleReplyLike,
  onEditReply,
  onDeleteReply,
  onOpenUserProfile,
}) {
  const isOwn = comment.username === currentUser.username;
  const isEditing = editState.commentId === comment.id && editState.parentId == null;
  const isReplying = replyState.parentId === comment.id;

  return (
    <div className="rounded-xl border border-black/10 bg-black/[0.03] p-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onOpenUserProfile?.(comment.username)}
          className="rounded-full transition hover:opacity-85"
          aria-label={`Open ${comment.username} profile`}
        >
          <AvatarBadge value={comment.avatar} name={comment.username} size="h-7 w-7 text-[11px]" />
        </button>
        <button
          type="button"
          onClick={() => onOpenUserProfile?.(comment.username)}
          className="text-xs font-semibold text-slate-800 transition hover:opacity-85"
        >
          {comment.username} | {formatTimeAgo(comment.createdAt)}
          {comment.edited ? " | edited" : ""}
        </button>
      </div>

      {isEditing ? (
        <div className="mt-2">
          <input
            type="text"
            value={editState.value}
            onChange={(event) =>
              setEditState((state) => ({ ...state, value: event.target.value }))
            }
            className="h-9 w-full rounded-lg border border-black/15 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-black/50 focus:ring-2 focus:ring-black/10"
          />
          <div className="mt-2 flex gap-2">
            <button
              onClick={onSubmitEdit}
              className="rounded-md bg-black px-2.5 py-1 text-xs font-semibold text-white"
            >
              Save
            </button>
            <button
              onClick={() => setEditState({ commentId: null, parentId: null, value: "" })}
              className="rounded-md border border-black/15 px-2.5 py-1 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-2 text-sm text-slate-700">{comment.text}</p>
      )}

      <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation();
            onToggleCommentLike?.(comment.id);
          }}
          aria-label={comment.likedByUser ? "Unlike comment" : "Like comment"}
          className={`inline-flex items-center gap-1.5 transition hover:text-slate-900 ${
            comment.likedByUser ? "text-rose-500" : "text-slate-500"
          }`}
        >
          <HeartIcon filled={comment.likedByUser} />
          {comment.likes >= 1 ? <span className="font-medium text-slate-700">{comment.likes}</span> : null}
        </button>
        <button
          onClick={() =>
            setReplyState((state) =>
              state.parentId === comment.id
                ? { parentId: null, value: "" }
                : { parentId: comment.id, value: "" },
            )
          }
          className="hover:text-slate-900"
        >
          Reply
        </button>
        {isOwn ? (
          <>
            <button
              onClick={() => setEditState({ commentId: comment.id, parentId: null, value: comment.text })}
              className="hover:text-slate-900"
            >
              Edit
            </button>
            <button onClick={() => onDeleteComment(comment.id)} className="hover:text-slate-900">
              Delete
            </button>
          </>
        ) : null}
      </div>

      {isReplying ? (
        <div className="mt-3 flex gap-2">
          <input
            type="text"
            value={replyState.value}
            onChange={(event) =>
              setReplyState((state) => ({ ...state, value: event.target.value }))
            }
            placeholder="Write a reply..."
            className="h-9 flex-1 rounded-lg border border-black/15 bg-white px-2.5 text-sm text-slate-900 outline-none focus:border-black/50 focus:ring-2 focus:ring-black/10"
          />
          <button
            onClick={() => onSubmitReply(comment.id)}
            className="rounded-md bg-black px-2.5 py-1 text-xs font-semibold text-white"
          >
            Reply
          </button>
        </div>
      ) : null}

      {(comment.replies || []).length ? (
        <div className="mt-3 space-y-2 border-l border-black/10 pl-3">
          {comment.replies.map((reply) => {
            const isReplyOwn = reply.username === currentUser.username;
            const isEditingReply = editState.commentId === reply.id && editState.parentId === comment.id;
            return (
              <div key={reply.id} className="rounded-lg bg-white/70 p-2">
                <button
                  type="button"
                  onClick={() => onOpenUserProfile?.(reply.username)}
                  className="text-xs font-semibold text-slate-800 transition hover:opacity-85"
                >
                  {reply.username} | {formatTimeAgo(reply.createdAt)}
                  {reply.edited ? " | edited" : ""}
                </button>
                {isEditingReply ? (
                  <div className="mt-1">
                    <input
                      type="text"
                      value={editState.value}
                      onChange={(event) =>
                        setEditState((state) => ({ ...state, value: event.target.value }))
                      }
                      className="h-8 w-full rounded-md border border-black/15 bg-white px-2 text-xs text-slate-900 outline-none"
                    />
                    <div className="mt-1 flex gap-2">
                      <button onClick={onSubmitEdit} className="text-xs font-semibold text-slate-800">
                        Save
                      </button>
                      <button
                        onClick={() => setEditState({ commentId: null, parentId: null, value: "" })}
                        className="text-xs text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-1 text-sm text-slate-700">{reply.text}</p>
                )}
                <div className="mt-1 flex gap-3 text-xs text-slate-500">
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      onToggleReplyLike(comment.id, reply.id);
                    }}
                    aria-label={reply.likedByUser ? "Unlike comment reply" : "Like comment reply"}
                    className={`inline-flex items-center gap-1.5 transition hover:text-slate-900 ${
                      reply.likedByUser ? "text-rose-500" : "text-slate-500"
                    }`}
                  >
                    <HeartIcon filled={reply.likedByUser} />
                    {reply.likes >= 1 ? <span className="font-medium text-slate-700">{reply.likes}</span> : null}
                  </button>
                  {isReplyOwn ? (
                    <>
                      <button onClick={() => onEditReply(reply.id, comment.id)} className="hover:text-slate-900">
                        Edit
                      </button>
                      <button onClick={() => onDeleteReply(reply.id, comment.id)} className="hover:text-slate-900">
                        Delete
                      </button>
                    </>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}

function formatTimeAgo(createdAt) {
  const time = new Date(createdAt).getTime();
  if (!time) return "now";
  const diffMs = Date.now() - time;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "now";
  if (diffMin < 60) return `${diffMin}m`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}h`;
  const diffD = Math.floor(diffH / 24);
  if (diffD < 7) return `${diffD}d`;
  return new Date(createdAt).toLocaleDateString();
}

function HeartIcon({ filled }) {
  if (filled) {
    return (
      <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09A6.05 6.05 0 0116.5 3C19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" aria-hidden="true">
      <path
        d="M12.1 20.3l-.1.1-.11-.1C7.14 16.04 4 13.18 4 9.85 4 7.24 6 5.25 8.6 5.25c1.48 0 2.9.68 3.8 1.76a4.92 4.92 0 013.8-1.76c2.6 0 4.8 1.99 4.8 4.6 0 3.33-3.14 6.19-7.9 10.45z"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function AvatarBadge({ value, name, size = "h-9 w-9 text-xs" }) {
  const [height, width, textSize = "text-xs"] = size.split(" ");

  if (isImageUrl(value)) {
    return (
      <img
        src={value}
        alt={name || "Avatar"}
        className={`${height} ${width} rounded-full border border-black/10 object-cover`}
      />
    );
  }

  return (
    <span
      className={`flex ${height} ${width} items-center justify-center rounded-full bg-black/10 ${textSize} font-semibold text-slate-900`}
    >
      {initials(name, value)}
    </span>
  );
}

function isImageUrl(value) {
  const lower = String(value || "").toLowerCase();
  return lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("data:image/");
}

function initials(name, fallback) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return String(fallback || "US").slice(0, 2).toUpperCase();
}
