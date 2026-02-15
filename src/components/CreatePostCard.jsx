import { useState } from "react";

export function CreatePostCard({ user, onCreatePost, error, uploading }) {
  const [value, setValue] = useState("");
  const [selectedFile, setSelectedFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState("");
  const maxChars = 280;
  const canPost =
    (value.trim().length > 0 || selectedFile) &&
    value.length <= maxChars &&
    !submitting &&
    !uploading;

  const submitPost = async () => {
    if (!canPost) return;
    setSubmitting(true);
    setLocalError("");
    try {
      await onCreatePost({
        text: value.trim(),
        file: selectedFile,
      });
      setValue("");
      setSelectedFile(null);
    } catch (err) {
      setLocalError(err?.message || "Could not post. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mt-6 rounded-2xl border border-black/10 bg-white p-4 shadow-[0_20px_55px_-40px_rgba(0,0,0,0.22)]">
      <div className="flex items-center gap-3">
        <AvatarBadge value={user.avatar} name={user.name} />
        <div>
          <p className="text-base font-semibold text-slate-900">{user.name}</p>
          <p className="text-xs text-slate-500">{user.username}</p>
        </div>
      </div>

      <textarea
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Share what you are building..."
        className="mt-4 h-28 w-full resize-none rounded-xl border border-black/15 bg-slate-50 px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-black/50 focus:ring-2 focus:ring-black/10"
      />

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-black/15 bg-black/[0.03] text-slate-700 transition hover:border-black/35 hover:text-slate-900"
          title="Add media"
          aria-label="Add media"
        >
          <MediaIcon />
          <input
            type="file"
            accept="image/*,video/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0] || null;
              setSelectedFile(file);
            }}
          />
        </label>
        {selectedFile ? (
          <span className="rounded-full border border-black/15 bg-white px-3 py-1.5 text-xs text-slate-700">
            {selectedFile.name}
          </span>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className={`text-xs ${value.length > maxChars ? "text-slate-900" : "text-slate-500"}`}>
          {value.length}/{maxChars}
        </p>
        <button
          onClick={submitPost}
          disabled={!canPost}
          className="rounded-full bg-black px-4 py-2 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-500"
        >
          {submitting || uploading ? "Posting..." : "Post"}
        </button>
      </div>

      {localError || error ? (
        <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {localError || error}
        </p>
      ) : null}
    </section>
  );
}

function MediaIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-4.5 w-4.5 stroke-current" fill="none" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="14" rx="2.5" strokeWidth="1.8" />
      <circle cx="9" cy="10" r="1.4" strokeWidth="1.8" />
      <path d="M5.5 16l4.1-4 2.9 2.7 2.1-2 3.9 3.3" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AvatarBadge({ value, name }) {
  if (isImageUrl(value)) {
    return (
      <img
        src={value}
        alt={name || "Avatar"}
        className="h-10 w-10 rounded-full border border-black/10 object-cover"
      />
    );
  }

  return (
    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-black/10 text-sm font-semibold text-slate-900">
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
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return String(fallback || "US").slice(0, 2).toUpperCase();
}
