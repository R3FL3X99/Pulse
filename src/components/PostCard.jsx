import { useEffect, useRef, useState } from "react";
import { MediaViewerModal } from "./MediaViewerModal";
import { formatTimeAgo } from "../utils/time";

export function PostCard({
  post,
  onToggleLike,
  onOpenComments,
  onShare,
  onToggleRepost,
  onToggleBookmark,
  onOpenPost,
  onOpenAuthorProfile,
  isFollowing = false,
  onToggleFollow,
  canFollow = true,
  isBlocked = false,
  onToggleBlock,
  canBlock = true,
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [mediaViewerOpen, setMediaViewerOpen] = useState(false);
  const [copyLabel, setCopyLabel] = useState("Copy link");
  const menuRef = useRef(null);

  useEffect(() => {
    if (!menuOpen) return undefined;

    const onPointerDown = (event) => {
      if (!menuRef.current?.contains(event.target)) {
        setMenuOpen(false);
      }
    };

    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [menuOpen]);

  useEffect(() => {
    if (!shareModalOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") {
        setShareModalOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [shareModalOpen]);

  const handleCopyLink = async () => {
    const link = `${window.location.origin}/app/home/comments/${post.id}`;
    try {
      await navigator.clipboard.writeText(link);
      setCopyLabel("Copied");
      setTimeout(() => setCopyLabel("Copy link"), 1200);
    } catch {
      setCopyLabel("Copy failed");
      setTimeout(() => setCopyLabel("Copy link"), 1200);
    }
    setMenuOpen(false);
  };

  const handleGoToPost = () => {
    onOpenPost?.(post.id);
    setMenuOpen(false);
  };

  const openShareModal = () => {
    setMenuOpen(false);
    setShareModalOpen(true);
  };

  const handleShareTo = (destination) => {
    onShare?.(post.id, destination);
    setShareModalOpen(false);
  };

  const shareTargets = [
    { label: "Story", icon: <StoryIcon />, hidden: !isShareableMediaForStory(post.image) },
    { label: "DM", icon: <DirectMessageIcon /> },
    { label: "WhatsApp", icon: <WhatsAppIcon /> },
    { label: "X", icon: <XIcon /> },
  ].filter((item) => !item.hidden);

  const mediaType = inferMediaType(post.image);
  const postTimeLabel = formatTimeAgo(post.createdAt || post.created_at || post.time);

  return (
    <>
      <article
        id={`post-${post.id}`}
        className="group rounded-2xl border border-black/10 bg-white p-5 shadow-[0_25px_55px_-40px_rgba(0,0,0,0.2)] transition duration-300 hover:-translate-y-[1px] hover:border-black/30"
      >
        <div className="relative flex min-w-0 items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => onOpenAuthorProfile?.(post)}
            className="rounded-full transition hover:opacity-90"
            aria-label={`Open ${post.name} profile`}
          >
            <AvatarBadge value={post.avatar} name={post.name} size="h-11 w-11" />
          </button>
          <div className="min-w-0">
            <button
              type="button"
              onClick={() => onOpenAuthorProfile?.(post)}
              className="block max-w-full truncate text-left text-base font-semibold tracking-tight text-slate-900 transition hover:opacity-80"
            >
              {post.name}
            </button>
            <p className="flex min-w-0 items-center gap-1.5 text-xs text-slate-500">
              <span className="inline-block min-w-0 max-w-[11rem] truncate align-bottom">{post.username}</span>
              <SeparatorDot />
              <span className="shrink-0 whitespace-nowrap">{postTimeLabel}</span>
              {isFollowing ? (
                <>
                  <SeparatorDot />
                  <span className="shrink-0 whitespace-nowrap">Following</span>
                </>
              ) : null}
            </p>
          </div>
        </div>

        <div ref={menuRef} className="relative">
          <button
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="More options"
            className="inline-flex items-center rounded-full p-2 text-slate-500 transition hover:bg-black/5 hover:text-slate-900"
          >
            <MoreIcon />
          </button>

          {menuOpen ? (
            <div className="absolute right-0 top-10 z-20 min-w-[150px] rounded-xl border border-black/10 bg-white p-1 shadow-[0_20px_45px_-30px_rgba(0,0,0,0.35)]">
              <MenuButton
                label="Share to..."
                onClick={openShareModal}
              />
              <MenuButton
                label="Report"
                onClick={() => {
                  setMenuOpen(false);
                }}
              />
              {canFollow ? (
                <MenuButton
                  label={isFollowing ? "Unfollow" : "Follow"}
                  onClick={() => {
                    onToggleFollow?.(post);
                    setMenuOpen(false);
                  }}
                />
              ) : null}
              {canBlock ? (
                <MenuButton
                  label={isBlocked ? "Unblock" : "Block"}
                  onClick={() => {
                    onToggleBlock?.(post);
                    setMenuOpen(false);
                  }}
                />
              ) : null}
              <MenuButton label={copyLabel} onClick={handleCopyLink} />
              <MenuButton label="Go to post" onClick={handleGoToPost} />
            </div>
          ) : null}
        </div>
      </div>

      <p className="mt-4 text-sm leading-relaxed text-slate-700">{post.content}</p>

      {post.image ? (
        <MediaPreview
          src={post.image}
          onOpen={() => setMediaViewerOpen(true)}
        />
      ) : null}

      <div className="mt-5 flex items-center justify-between text-xs">
        <div className="flex items-center gap-1">
          <button
            onClick={() => onToggleLike?.(post.id)}
            aria-label="Like post"
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 transition ${
              post.liked ? "text-rose-500" : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <HeartIcon filled={post.liked} />
            {post.likes > 0 ? <span className="font-medium">{post.likes}</span> : null}
          </button>

          <button
            onClick={() => onOpenComments?.(post.id)}
            aria-label="Open comments"
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-slate-500 transition hover:text-slate-900"
          >
            <CommentIcon />
            {post.comments > 0 ? <span className="font-medium">{post.comments}</span> : null}
          </button>

          <button
            onClick={() => onToggleRepost?.(post.id)}
            aria-label="Repost"
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 transition ${
              post.reposted ? "text-emerald-600" : "text-slate-500 hover:text-slate-900"
            }`}
          >
            <RepostIcon />
            {post.reposts > 0 ? <span className="font-medium">{post.reposts}</span> : null}
          </button>

          <button
            onClick={openShareModal}
            aria-label="Share post"
            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-slate-500 transition hover:text-slate-900"
          >
            <ShareIcon />
            {post.shares > 0 ? <span className="font-medium">{post.shares}</span> : null}
          </button>
        </div>

        <button
          onClick={() => onToggleBookmark?.(post.id)}
          aria-label={post.bookmarked ? "Remove bookmark" : "Save bookmark"}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 transition ${
            post.bookmarked ? "text-slate-900" : "text-slate-500 hover:text-slate-900"
          }`}
        >
          <BookmarkIcon filled={post.bookmarked} />
          {post.saves > 0 ? <span className="font-medium">{post.saves}</span> : null}
        </button>
      </div>
      </article>

      {mediaViewerOpen ? (
        <MediaViewerModal
          key={post.image || String(post.id)}
          src={post.image}
          type={mediaType}
          onClose={() => setMediaViewerOpen(false)}
        />
      ) : null}

      {shareModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={() => setShareModalOpen(false)}>
          <div
            className="w-full max-w-sm rounded-2xl border border-black/10 bg-white p-5 shadow-[0_30px_80px_-40px_rgba(0,0,0,0.45)]"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-base font-semibold text-slate-900">Share Post</p>
                <p className="mt-1 text-xs text-slate-500">Choose where you want to share it.</p>
              </div>
              <button
                onClick={() => setShareModalOpen(false)}
                className="rounded-full p-1 text-slate-500 transition hover:bg-black/5 hover:text-slate-900"
                aria-label="Close share modal"
              >
                <CloseIcon />
              </button>
            </div>

            <div className={`mt-4 grid gap-2 ${shareTargets.length >= 4 ? "grid-cols-4" : "grid-cols-3"}`}>
              {shareTargets.map((item) => (
                <button
                  key={item.label}
                  onClick={() => handleShareTo(item.label)}
                  className="rounded-xl border border-black/10 bg-black/[0.02] px-2 py-3 text-center transition hover:border-black/30 hover:bg-black/[0.05]"
                >
                  <span className="mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-black text-white">
                    {item.icon}
                  </span>
                  <span className="mt-1 block text-[11px] font-medium text-slate-700">{item.label}</span>
                </button>
              ))}
            </div>

            <button
              onClick={handleCopyLink}
              className="mt-4 w-full rounded-xl border border-black/15 px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-black/[0.03] hover:text-slate-900"
            >
              {copyLabel}
            </button>
          </div>
        </div>
      ) : null}
    </>
  );
}

function MediaPreview({ src, onOpen }) {
  const isGradient = String(src).startsWith("linear-gradient(");
  const isVideo = inferMediaType(src) === "video";

  if (isGradient) {
    return <div className="mt-4 h-52 rounded-xl border border-black/15" style={{ background: src }} />;
  }

  if (isVideo) {
    return (
      <button
        type="button"
        onClick={(event) => {
          event.stopPropagation();
          onOpen?.();
        }}
        className="group relative mt-4 w-full overflow-hidden rounded-xl border border-black/15 bg-black"
        aria-label="Open video"
      >
        <div className="aspect-[16/9] w-full">
          <video
            src={src}
            muted
            playsInline
            loop
            className="h-full w-full object-cover opacity-95 transition group-hover:opacity-100"
          />
        </div>
        <span className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-black/55 text-white ring-1 ring-white/20 transition group-hover:bg-black/70">
            <PlayIcon />
          </span>
        </span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(event) => {
        event.stopPropagation();
        onOpen?.();
      }}
      className="mt-4 w-full overflow-hidden rounded-xl border border-black/15 bg-black/[0.02]"
      aria-label="Open image"
    >
      <div className="aspect-[16/9] w-full">
        <img src={src} alt="Post media" className="h-full w-full object-cover" />
      </div>
    </button>
  );
}

function isShareableMediaForStory(imageSource) {
  const source = String(imageSource || "");
  if (!source) return false;
  if (source.startsWith("linear-gradient(")) return false;
  return true;
}

function inferMediaType(src) {
  const lower = String(src || "").toLowerCase();
  if (
    lower.includes("/video/upload/") ||
    [".mp4", ".mov", ".webm", ".m4v", ".avi"].some((ext) => lower.includes(ext))
  ) {
    return "video";
  }
  return "image";
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden="true">
      <path d="M9.5 7.7v8.6a.8.8 0 001.2.7l7.4-4.3a.8.8 0 000-1.4l-7.4-4.3a.8.8 0 00-1.2.7z" />
    </svg>
  );
}

function AvatarBadge({ value, name, size = "h-10 w-10" }) {
  if (isImageUrl(value)) {
    return (
      <img
        src={value}
        alt={name || "Avatar"}
        className={`${size} rounded-full border border-black/10 object-cover`}
      />
    );
  }

  return (
    <div
      className={`flex ${size} items-center justify-center rounded-full border border-black/10 bg-slate-100 text-sm font-semibold text-slate-800`}
    >
      {initials(name, value)}
    </div>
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
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return String(fallback || "US").slice(0, 2).toUpperCase();
}

function MenuButton({ label, onClick }) {
  return (
    <button
      onClick={onClick}
      className="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 transition hover:bg-black/5 hover:text-slate-900"
    >
      {label}
    </button>
  );
}

function MoreIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current" aria-hidden="true">
      <circle cx="12" cy="5" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="12" cy="19" r="1.8" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function SeparatorDot() {
  return <span className="inline-block h-1 w-1 rounded-full bg-slate-400" aria-hidden="true" />;
}

function StoryIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="7.5" strokeWidth="1.8" />
      <circle cx="12" cy="12" r="3" strokeWidth="1.8" />
    </svg>
  );
}

function DirectMessageIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 stroke-current" fill="none" aria-hidden="true">
      <path d="M4 11.5L20 4l-5.8 16-2.8-5-5.4-3.5z" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  );
}

function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M12.02 3.5a8.48 8.48 0 00-7.37 12.68L3.5 20.5l4.43-1.14A8.5 8.5 0 1012.02 3.5zm0 15.48a6.95 6.95 0 01-3.54-.96l-.25-.15-2.63.67.7-2.56-.16-.27a6.98 6.98 0 1111.87-.74 6.96 6.96 0 01-5.99 4.01z" />
      <path d="M15.9 13.85c-.2-.1-1.2-.6-1.39-.67-.19-.07-.33-.1-.47.1-.14.2-.54.67-.66.8-.12.14-.24.15-.44.05-.2-.1-.85-.31-1.62-.98-.6-.53-1-1.17-1.12-1.37-.12-.2-.01-.31.09-.4.09-.08.2-.2.3-.3.1-.1.14-.18.21-.3.07-.12.03-.23-.02-.33-.05-.1-.47-1.13-.64-1.55-.17-.4-.34-.35-.47-.36h-.4c-.14 0-.36.05-.55.24-.19.2-.72.7-.72 1.7s.74 1.96.84 2.1c.1.13 1.45 2.2 3.5 3.09.49.21.87.34 1.16.44.49.16.94.14 1.3.08.4-.06 1.2-.49 1.37-.97.17-.48.17-.89.12-.97-.04-.08-.18-.13-.38-.23z" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4 fill-current" aria-hidden="true">
      <path d="M4.5 4h4.2l3.5 4.9L16.5 4H19l-5.7 6.5L20 20h-4.2l-4-5.6L6.9 20H4.4l6.1-7L4.5 4zm3 1.7H6.8l9.2 12.6h.7L7.5 5.7z" />
    </svg>
  );
}

function RepostIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <path
        d="M16.8 5.8L19.8 8.8l-3 3"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M19.8 8.8H8.9a2.9 2.9 0 00-2.9 2.9v.9"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M7.2 18.2l-3-3 3-3"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M4.2 15.2h10.9a2.9 2.9 0 002.9-2.9v-.9"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HeartIcon({ filled }) {
  if (filled) {
    return (
      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current" aria-hidden="true">
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09A6.05 6.05 0 0116.5 3C19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <path
        d="M12.1 20.3l-.1.1-.11-.1C7.14 16.04 4 13.18 4 9.85 4 7.24 6 5.25 8.6 5.25c1.48 0 2.9.68 3.8 1.76a4.92 4.92 0 013.8-1.76c2.6 0 4.8 1.99 4.8 4.6 0 3.33-3.14 6.19-7.9 10.45z"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function CommentIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <path
        d="M12 4.5c4.97 0 9 3.35 9 7.5s-4.03 7.5-9 7.5c-1.08 0-2.12-.16-3.09-.46L4 20l1.46-3.34C4.53 15.4 3 13.79 3 12c0-4.15 4.03-7.5 9-7.5z"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <path
        d="M14 6l6 6-6 6M20 12H9a4 4 0 00-4 4v2"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function BookmarkIcon({ filled }) {
  if (filled) {
    return (
      <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 fill-current" aria-hidden="true">
        <path d="M7 4.75A1.75 1.75 0 005.25 6.5v13.08a.42.42 0 00.69.32L12 14.64l6.06 5.26a.42.42 0 00.69-.32V6.5A1.75 1.75 0 0017 4.75H7z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <path
        d="M7 4.75h10A1.75 1.75 0 0118.75 6.5v13.08a.42.42 0 01-.69.32L12 14.64 5.94 19.9a.42.42 0 01-.69-.32V6.5A1.75 1.75 0 017 4.75z"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
