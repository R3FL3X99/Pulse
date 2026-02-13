import { useMemo, useState } from "react";

export function ExploreTab({
  topics,
  people,
  isFollowingAuthor,
  onToggleFollow,
  canInteractWithUser,
  onToggleBlock,
  onOpenProfile,
}) {
  const [query, setQuery] = useState("");

  const filteredTopics = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return topics;
    return topics.filter((item) => item.title.toLowerCase().includes(value));
  }, [query, topics]);

  const filteredPeople = useMemo(() => {
    const value = query.trim().toLowerCase();
    if (!value) return people;
    return people.filter(
      (item) =>
        item.name.toLowerCase().includes(value) ||
        item.username.toLowerCase().includes(value) ||
        item.niche.toLowerCase().includes(value),
    );
  }, [query, people]);

  return (
    <section className="mt-2 space-y-4">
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

      <div className="grid gap-4 md:grid-cols-2">
        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Trending Topics</p>
          <div className="mt-3 space-y-2">
            {filteredTopics.map((topic) => (
              <div key={topic.id} className="rounded-xl border border-black/10 bg-black/[0.03] px-3 py-2.5">
                <p className="text-sm font-semibold text-slate-900">{topic.title}</p>
                <div className="mt-1 flex items-center justify-between text-xs">
                  <span className="text-slate-500">{topic.posts}</span>
                  <span className="text-slate-700">{topic.trend}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl border border-black/10 bg-white p-4">
          <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Suggested People</p>
          <div className="mt-3 space-y-2">
            {filteredPeople.length ? filteredPeople.map((person) => {
              const following = isFollowingAuthor?.(person.username);
              const canInteract = canInteractWithUser?.(person) ?? true;
              return (
                <div key={person.id} className="flex items-center justify-between rounded-xl border border-black/10 bg-black/[0.03] px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenProfile?.(person)}
                    className="flex items-center gap-2.5 text-left transition hover:opacity-85"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-full bg-black/10 text-xs font-semibold text-slate-900">
                      {person.avatar}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900">{person.name}</p>
                      <p className="text-xs text-slate-500">
                        {person.username} | {person.niche}
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => onToggleBlock?.(person)}
                      className="rounded-full border border-black/15 px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-black/35 hover:text-slate-900"
                    >
                      Block
                    </button>
                    <button
                      onClick={() => onToggleFollow?.(person)}
                      disabled={!canInteract}
                      className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                        following
                          ? "border-black/20 bg-black/[0.06] text-slate-800 hover:bg-black/[0.1]"
                          : "border-black/15 text-slate-700 hover:border-black/40 hover:text-slate-900"
                      } ${!canInteract ? "cursor-not-allowed opacity-50" : ""}`}
                    >
                      {following ? "Following" : "Follow"}
                    </button>
                  </div>
                </div>
              );
            }) : (
              <div className="rounded-xl border border-black/10 bg-black/[0.02] px-3 py-4">
                <p className="text-sm font-medium text-slate-900">No suggested people right now.</p>
                <p className="mt-1 text-xs text-slate-600">Try another search term.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
