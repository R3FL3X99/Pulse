import { PostCard } from "../PostCard";

export function BookmarksTab({
  posts,
  onToggleLike,
  onOpenComments,
  onOpenPost,
  onOpenAuthorProfile,
  onShare,
  onToggleRepost,
  onToggleBookmark,
  isFollowingAuthor,
  onToggleFollow,
  canFollowAuthor,
  isBlockedAuthor,
  onToggleBlock,
  collections,
  activeCollection,
  onSelectCollection,
  onCreateCollection,
  onAssignCollection,
  getPostCollection,
}) {
  const hasCollections = collections?.length > 0;

  return (
    <section className="mt-2">
      <div className="rounded-2xl border border-black/10 bg-white p-4">
        <p className="text-xs uppercase tracking-[0.18em] text-slate-500">Saved Posts</p>
        <p className="mt-1 text-sm text-slate-600">Posts you saved for later will show here.</p>
        <div className="mt-4">
          <CreateCollectionForm onCreateCollection={onCreateCollection} />
        </div>

        {hasCollections ? (
          <div className="mt-3 flex flex-wrap gap-2">
            <CollectionChip
              label="All"
              active={activeCollection === "All"}
              onClick={() => onSelectCollection("All")}
            />
            {collections.map((collection) => (
              <CollectionChip
                key={collection}
                label={collection}
                active={activeCollection === collection}
                onClick={() => onSelectCollection(collection)}
              />
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-4 space-y-4">
        {posts.length ? (
          posts.map((post, index) => (
            <div key={post.id} className="feed-reveal" style={{ animationDelay: `${index * 60}ms` }}>
              <div className="mb-2 flex items-center justify-end">
                <label className="flex items-center gap-2 text-xs text-slate-500">
                  Folder
                  <select
                    value={getPostCollection?.(post.id) || "General"}
                    onChange={(event) => onAssignCollection?.(post.id, event.target.value)}
                    className="rounded-lg border border-black/15 bg-white px-2 py-1 text-xs text-slate-700 outline-none transition focus:border-black/40"
                  >
                    {(collections || ["General"]).map((collection) => (
                      <option key={collection} value={collection}>
                        {collection}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <PostCard
                post={post}
                onToggleLike={onToggleLike}
                onOpenComments={onOpenComments}
                onOpenPost={onOpenPost}
                onOpenAuthorProfile={onOpenAuthorProfile}
                onShare={onShare}
                onToggleRepost={onToggleRepost}
                onToggleBookmark={onToggleBookmark}
                isFollowing={isFollowingAuthor?.(post.authorId, post)}
                onToggleFollow={onToggleFollow}
                canFollow={canFollowAuthor?.(post)}
                isBlocked={isBlockedAuthor?.(post)}
                onToggleBlock={onToggleBlock}
                canBlock={canFollowAuthor?.(post) || isBlockedAuthor?.(post)}
              />
            </div>
          ))
        ) : (
          <div className="rounded-2xl border border-black/10 bg-white p-6">
            <p className="text-sm text-slate-700">No bookmarks yet.</p>
            <p className="mt-1 text-xs text-slate-500">
              Save posts from Home and assign them to folders here.
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

function CreateCollectionForm({ onCreateCollection }) {
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const raw = String(form.get("collection") || "");
        const created = onCreateCollection?.(raw);
        if (created) {
          event.currentTarget.reset();
        }
      }}
    >
      <input
        name="collection"
        type="text"
        placeholder="New folder..."
        className="h-9 flex-1 rounded-lg border border-black/15 bg-slate-50 px-3 text-sm text-slate-900 outline-none transition focus:border-black/40 focus:ring-2 focus:ring-black/10"
      />
      <button
        type="submit"
        className="h-9 rounded-lg bg-black px-3 text-xs font-semibold text-white transition hover:bg-slate-800"
      >
        Add
      </button>
    </form>
  );
}

function CollectionChip({ label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
        active ? "bg-black text-white" : "bg-black/[0.05] text-slate-700 hover:bg-black/10"
      }`}
    >
      {label}
    </button>
  );
}
