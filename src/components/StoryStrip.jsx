export function StoryStrip({ stories, onOpenStory, onCreateStory, onOpenProfile, creating, error }) {
  return (
    <section className="rounded-2xl border border-black/10 bg-white p-4 shadow-[0_15px_45px_-35px_rgba(0,0,0,0.35)]">
      <div className="flex items-center gap-3 overflow-x-auto pb-1">
        <CreateStoryButton onCreateStory={onCreateStory} creating={creating} />
        {stories.map((story) => (
          <div
            key={story.id}
            className="group flex min-w-[86px] flex-col items-center gap-2 text-center"
          >
            <button type="button" onClick={() => onOpenStory?.(story.id)}>
              <StoryAvatar story={story} />
            </button>
            <button
              type="button"
              onClick={() => onOpenProfile?.(story.id)}
              className="text-xs text-slate-600 transition hover:text-slate-900"
            >
              {story.name}
            </button>
          </div>
        ))}
      </div>
      {error ? (
        <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      ) : null}
    </section>
  );
}

function CreateStoryButton({ onCreateStory, creating }) {
  return (
    <label
      className={`group flex min-w-[86px] flex-col items-center gap-2 text-center ${
        creating ? "cursor-not-allowed opacity-70" : "cursor-pointer"
      }`}
    >
      <span className="flex h-14 w-14 items-center justify-center rounded-full border border-black/30 bg-black text-base font-semibold text-white transition group-hover:scale-105 group-hover:bg-slate-800">
        {creating ? (
          <span className="inline-flex h-6 w-6 animate-spin rounded-full border-2 border-white/30 border-t-white" />
        ) : (
          "+"
        )}
      </span>
      <span className="text-xs text-slate-800">{creating ? "Uploading..." : "New Story"}</span>
      <input
        type="file"
        accept="image/*,video/*"
        className="hidden"
        disabled={Boolean(creating)}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          Promise.resolve(onCreateStory?.(file))
            .catch(() => {})
            .finally(() => {
              event.currentTarget.value = "";
            });
        }}
      />
    </label>
  );
}

function StoryAvatar({ story }) {
  const ringClass = story.hasUnseen
    ? "story-ring-glow border-transparent bg-gradient-to-br from-pink-500 via-orange-400 to-yellow-300 p-[2px]"
    : "border border-black/10";

  if (isImageUrl(story.avatar)) {
    return (
      <span className={`block h-14 w-14 rounded-full transition group-hover:scale-105 ${ringClass}`}>
        <img
          src={story.avatar}
          alt={story.name}
          className={`h-full w-full rounded-full object-cover ${story.hasUnseen ? "border-2 border-white" : ""}`}
        />
      </span>
    );
  }

  return (
    <span
      className={`flex h-14 w-14 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold text-slate-700 transition group-hover:scale-105 ${ringClass}`}
    >
      {story.avatar}
    </span>
  );
}

function isImageUrl(value) {
  const lower = String(value || "").toLowerCase();
  return lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("data:image/") || lower.startsWith("blob:");
}
