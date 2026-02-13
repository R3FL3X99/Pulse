import { useEffect, useMemo, useRef, useState } from "react";

const IMAGE_DURATION_MS = 5000;

export function StoryViewer({
  open,
  activeItem,
  currentUserName,
  currentUserAvatar,
  itemsForCurrentUser,
  currentItemIndex,
  onClose,
  onAdvance,
}) {
  const [progress, setProgress] = useState(0);
  const videoRef = useRef(null);

  const isVideo = useMemo(() => activeItem?.mediaType === "video", [activeItem]);

  useEffect(() => {
    if (!open || !activeItem || isVideo) return undefined;

    const startedAt = Date.now();
    const intervalId = setInterval(() => {
      const elapsed = Date.now() - startedAt;
      setProgress(Math.min((elapsed / IMAGE_DURATION_MS) * 100, 100));
    }, 40);
    const timeoutId = setTimeout(() => {
      onAdvance?.();
    }, IMAGE_DURATION_MS);

    return () => {
      clearInterval(intervalId);
      clearTimeout(timeoutId);
    };
  }, [activeItem, isVideo, onAdvance, open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
      if (event.key === "ArrowRight" || event.key === " ") onAdvance?.();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onAdvance, onClose, open]);

  if (!open || !activeItem) return null;

  return (
    <div className="fixed inset-0 z-[70] bg-black/95 text-white">
      <div className="mx-auto flex h-full w-full max-w-md flex-col" onClick={onAdvance}>
        <div className="px-3 pt-3">
          <div className="flex gap-1">
            {itemsForCurrentUser.map((item, index) => (
              <div key={item.id} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                <div
                  className="h-full rounded-full bg-white transition-[width] duration-75"
                  style={{
                    width:
                      index < currentItemIndex
                        ? "100%"
                        : index === currentItemIndex
                          ? `${progress}%`
                          : "0%",
                  }}
                />
              </div>
            ))}
          </div>

          <div className="mt-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Avatar value={currentUserAvatar} label={currentUserName} />
              <p className="text-sm font-semibold">
                {currentUserName}
                <span className="ml-1 text-xs font-medium text-white/75">
                  {formatStoryTime(activeItem.createdAt)}
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onClose?.();
              }}
              className="rounded-full p-1 text-white/85 transition hover:bg-white/10 hover:text-white"
              aria-label="Close story"
            >
              <CloseIcon />
            </button>
          </div>
        </div>

        <div className="relative mt-3 flex min-h-0 flex-1 items-center justify-center overflow-hidden px-3 pb-4">
          {isVideo ? (
            <video
              ref={videoRef}
              src={activeItem.mediaUrl}
              className="h-full w-full rounded-2xl bg-black object-contain pointer-events-none"
              autoPlay
              muted
              playsInline
              onTimeUpdate={(event) => {
                const duration = event.currentTarget.duration || 0;
                const currentTime = event.currentTarget.currentTime || 0;
                if (!duration) return;
                setProgress(Math.min((currentTime / duration) * 100, 100));
              }}
              onEnded={() => onAdvance?.()}
            />
          ) : (
            <img
              src={activeItem.mediaUrl}
              alt="Story"
              className="h-full w-full rounded-2xl bg-black object-contain pointer-events-none"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function formatStoryTime(createdAt) {
  const time = new Date(createdAt).getTime();
  if (!time) return "just now";

  const diffMs = Date.now() - time;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}min ago`;

  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `${diffH}${diffH === 1 ? "hr" : "hrs"} ago`;

  const diffD = Math.floor(diffH / 24);
  return `${diffD}d ago`;
}

function Avatar({ value, label }) {
  if (isImageUrl(value)) {
    return <img src={value} alt={label} className="h-8 w-8 rounded-full border border-white/20 object-cover" />;
  }
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15 text-xs font-semibold text-white">
      {String(value || "U").slice(0, 2).toUpperCase()}
    </span>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 stroke-current" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function isImageUrl(value) {
  const lower = String(value || "").toLowerCase();
  return lower.startsWith("http://") || lower.startsWith("https://") || lower.startsWith("data:image/") || lower.startsWith("blob:");
}
