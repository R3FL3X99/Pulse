export function RightPanel({ user, trendingTags }) {
  return (
    <aside className="sticky top-5 hidden h-[calc(100vh-2.5rem)] w-72 flex-col gap-4 xl:flex">
      <div className="rounded-3xl border border-black/10 bg-white p-5">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Your Profile</p>
        <div className="mt-3 flex items-center gap-3">
          <AvatarBadge value={user.avatar} name={user.name} />
          <div>
            <p className="text-sm font-semibold text-slate-900">{user.name}</p>
            <p className="text-xs text-slate-500">{user.username}</p>
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-600">{user.bio}</p>
      </div>

      <div className="rounded-3xl border border-black/10 bg-white p-5">
        <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Trending</p>
        <div className="mt-3 space-y-2">
          {trendingTags.map((tag) => (
            <button
              key={tag}
              className="block w-full rounded-xl bg-black/[0.03] px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-black/10 hover:text-slate-900"
            >
              {tag}
            </button>
          ))}
        </div>
      </div>
    </aside>
  );
}

function AvatarBadge({ value, name }) {
  if (isImageUrl(value)) {
    return (
      <img
        src={value}
        alt={name || "Avatar"}
        className="h-12 w-12 rounded-full border border-black/10 object-cover"
      />
    );
  }

  return (
    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/10 text-sm font-semibold text-slate-900">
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
