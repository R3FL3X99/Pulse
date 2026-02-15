import { useEffect, useMemo, useState } from "react";
import { fetchUserSuggestions } from "../../api/userApi";

export function ExploreTab({
  token,
  topics,
  isFollowingAuthor,
  onToggleFollow,
  canInteractWithUser,
  onToggleBlock,
  onOpenProfile,
}) {
  const [query, setQuery] = useState("");
  const [suggestedPeople, setSuggestedPeople] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [followPendingIds, setFollowPendingIds] = useState(() => new Set());
  const [followError, setFollowError] = useState("");
  const [blockPendingIds, setBlockPendingIds] = useState(() => new Set());
  const [blockError, setBlockError] = useState("");

  const filteredTopics = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return topics;
    return topics.filter((item) => item.title.toLowerCase().includes(value));
  }, [query, topics]);

  const filteredPeople = useMemo(() => {
    const value = query.trim().toLowerCase();
    const list = token ? suggestedPeople : [];
    if (!value) return list;
    return list.filter((item) => {
      const name = String(item.name || "").toLowerCase();
      const username = String(item.username || "").toLowerCase();
      return name.includes(value) || username.includes(value);
    });
  }, [query, suggestedPeople, token]);

  useEffect(() => {
    let cancelled = false;
    if (!token) {
      return undefined;
    }

    // Avoid calling setState synchronously inside the effect body (lint rule).
    Promise.resolve().then(() => {
      if (cancelled) return;
      setLoading(true);
      setError("");
    });
    fetchUserSuggestions(token, 12)
      .then((rows) => {
        if (cancelled) return;
        setSuggestedPeople(rows || []);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err?.message || "Could not load suggested people.");
        setSuggestedPeople([]);
      })
      .finally(() => {
        if (cancelled) return;
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const toggleFollowSafe = async (person) => {
    const idKey = String(person?.id || person?.username || "");
    if (!idKey) return;
    if (followPendingIds.has(idKey)) return;

    setFollowError("");
    setFollowPendingIds((current) => new Set([...Array.from(current), idKey]));
    try {
      await onToggleFollow?.(person);
    } catch (err) {
      setFollowError(err?.message || "Could not update follow. Try again.");
    } finally {
      setFollowPendingIds((current) => {
        const next = new Set(current);
        next.delete(idKey);
        return next;
      });
    }
  };

  const toggleBlockSafe = async (person) => {
    const idKey = String(person?.id || person?.username || "");
    if (!idKey) return;
    if (blockPendingIds.has(idKey)) return;

    setBlockError("");
    setBlockPendingIds((current) => new Set([...Array.from(current), idKey]));
    try {
      await onToggleBlock?.(person);
      // If block succeeded, remove from suggestions list to avoid confusion.
      setSuggestedPeople((current) =>
        current.filter((entry) => String(entry?.id || entry?.username || "") !== idKey),
      );
    } catch (err) {
      setBlockError(err?.message || "Could not update block. Try again.");
    } finally {
      setBlockPendingIds((current) => {
        const next = new Set(current);
        next.delete(idKey);
        return next;
      });
    }
  };

  return (
    <section className="mt-2 w-full space-y-4 overflow-x-hidden">
      <div className="rounded-2xl border border-black/10 bg-white p-4">
        <label className="block">
          <span className="mb-2 block text-xs uppercase tracking-[0.18em] text-slate-500">
            Explore Search
          </span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search topic or people"
            className="w-full rounded-xl border border-black/15 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-500 focus:border-black/50 focus:ring-2 focus:ring-black/10"
          />
        </label>
      </div>

      <div className="grid w-full grid-cols-1 gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Trending Topics</p>
          <div className="mt-3 space-y-2">
            {filteredTopics.length ? (
              filteredTopics.map((topic) => (
                <div key={topic.id} className="rounded-xl border border-black/10 bg-black/[0.03] px-3 py-2.5">
                  <p className="text-sm font-semibold text-slate-900">{topic.title}</p>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className="text-slate-500">{topic.posts}</span>
                    <span className="text-slate-700">{topic.trend}</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="rounded-xl border border-black/10 bg-black/[0.02] px-3 py-4">
                <p className="text-sm font-medium text-slate-900">No topics yet.</p>
                <p className="mt-1 text-xs text-slate-600">Trending topics will appear as people post more.</p>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Suggested People</p>
          <div className="mt-3 space-y-2">
            {followError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {followError}
              </div>
            ) : null}
            {blockError ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {blockError}
              </div>
            ) : null}
            {loading ? (
              Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="flex items-center justify-between rounded-xl border border-black/10 bg-black/[0.03] px-3 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <div className="h-9 w-9 animate-pulse rounded-full bg-black/10" />
                    <div>
                      <div className="h-3 w-24 animate-pulse rounded bg-black/10" />
                      <div className="mt-2 h-3 w-36 animate-pulse rounded bg-black/10" />
                    </div>
                  </div>
                  <div className="h-7 w-20 animate-pulse rounded-full bg-black/10" />
                </div>
              ))
            ) : error ? (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-4">
                <p className="text-sm font-medium text-red-800">Could not load suggestions</p>
                <p className="mt-1 text-xs text-red-700">{error}</p>
              </div>
            ) : filteredPeople.length ? (
              filteredPeople.map((person) => {
                const following = isFollowingAuthor?.(person);
                const canInteract = canInteractWithUser?.(person) ?? true;
                const pendingKey = String(person?.id || person?.username || "");
                const pending = pendingKey ? followPendingIds.has(pendingKey) : false;
                return (
                  <div
                    key={person.id || person.username}
                    className="flex items-center justify-between gap-3 rounded-xl border border-black/10 bg-black/[0.03] px-3 py-2.5"
                  >
                    <button
                      type="button"
                      onClick={() => onOpenProfile?.(person)}
                      className="flex min-w-0 flex-1 items-center gap-2.5 text-left transition hover:opacity-85"
                    >
                      <Avatar value={person.avatar} name={person.name} />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">{person.name}</p>
                        <p className="truncate text-xs text-slate-500">{person.username}</p>
                      </div>
                    </button>
                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleBlockSafe(person)}
                        disabled={pendingKey ? blockPendingIds.has(pendingKey) : false}
                        className={`rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-black/35 hover:text-slate-900 ${
                          pendingKey && blockPendingIds.has(pendingKey) ? "cursor-not-allowed opacity-50" : ""
                        }`}
                      >
                        {pendingKey && blockPendingIds.has(pendingKey) ? "..." : "Block"}
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleFollowSafe(person)}
                        disabled={!canInteract || pending}
                        className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                          following
                            ? "border-black/20 bg-black/[0.06] text-slate-800 hover:bg-black/[0.1]"
                            : "border-black/15 text-slate-700 hover:border-black/40 hover:text-slate-900"
                        } ${!canInteract || pending ? "cursor-not-allowed opacity-50" : ""}`}
                      >
                        {pending ? "..." : following ? "Following" : "Follow"}
                      </button>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="rounded-xl border border-black/10 bg-black/[0.02] px-3 py-4">
                <p className="text-sm font-medium text-slate-900">No suggested people right now.</p>
                <p className="mt-1 text-xs text-slate-600">
                  Invite friends, or try searching by username.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function Avatar({ value, name }) {
  if (isImageUrl(value)) {
    return <img src={value} alt={name} className="h-9 w-9 rounded-full border border-black/10 object-cover" />;
  }
  return (
    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-black/10 text-xs font-semibold text-slate-900">
      {initials(name, value)}
    </div>
  );
}

function isImageUrl(value) {
  const lower = String(value || "").toLowerCase();
  return lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("data:image/") || lower.startsWith("blob:");
}

function initials(name, fallback) {
  const parts = String(name || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return String(fallback || "US").replace("@", "").slice(0, 2).toUpperCase();
}
