export function StoryStrip({ stories, onOpenStory, onCreateStory, onOpenProfile }) {
  return (
    <section className="rounded-2xl border border-black/10 bg-white p-4 shadow-[0_15px_45px_-35px_rgba(0,0,0,0.35)]">
      <div className="flex items-center gap-3 overflow-x-auto pb-1">
        <CreateStoryButton onCreateStory={onCreateStory} />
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
    </section>
  );
}

function CreateStoryButton({ onCreateStory }) {
  return (
    <label className="group flex min-w-[86px] cursor-pointer flex-col items-center gap-2 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full border border-black/30 bg-black text-base font-semibold text-white transition group-hover:scale-105 group-hover:bg-slate-800">
        +
      </span>
      <span className="text-xs text-slate-800">New Story</span>
      <input
        type="file"
        accept="image/*,video/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          onCreateStory?.(file);
          event.currentTarget.value = "";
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
