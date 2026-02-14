import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function MediaViewerModal({ src, type, onClose }) {
  const [zoomed, setZoomed] = useState(false);
  const lastTapRef = useRef(0);
  const closeBtnRef = useRef(null);
  const previouslyFocusedRef = useRef(null);

  const safeType = type === "video" ? "video" : "image";
  const safeSrc = String(src || "");
  const title = useMemo(() => (safeType === "video" ? "View video" : "View image"), [safeType]);

  useEffect(() => {
    previouslyFocusedRef.current = document.activeElement;
    closeBtnRef.current?.focus?.();

    // Lock background scroll while modal is open.
    const prevOverflow = document.body.style.overflow;
    const prevPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }

    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      document.body.style.paddingRight = prevPaddingRight;
      previouslyFocusedRef.current?.focus?.();
    };
  }, [onClose]);

  if (!safeSrc) return null;

  const handleTap = () => {
    const now = Date.now();
    const delta = now - lastTapRef.current;
    lastTapRef.current = now;
    if (delta > 0 && delta < 280) {
      setZoomed((value) => !value);
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={() => onClose?.()}
    >
      <div className="relative w-full max-w-4xl" onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          onClick={() => onClose?.()}
          aria-label="Close"
          ref={closeBtnRef}
          className="absolute right-2 top-2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
        >
          <CloseIcon />
        </button>

        {safeType === "video" ? (
          <video
            src={safeSrc}
            controls
            playsInline
            className="max-h-[82vh] w-full rounded-2xl bg-black object-contain shadow-[0_30px_90px_-55px_rgba(0,0,0,0.75)]"
          />
        ) : (
          <div className="w-full overflow-hidden rounded-2xl bg-black shadow-[0_30px_90px_-55px_rgba(0,0,0,0.75)]">
            <img
              src={safeSrc}
              alt="Post media"
              onClick={handleTap}
              onDoubleClick={() => setZoomed((value) => !value)}
              className={`max-h-[82vh] w-full select-none object-contain transition-transform duration-200 ${
                zoomed ? "scale-[1.8]" : "scale-100"
              }`}
              draggable="false"
            />
          </div>
        )}

        <p className="mt-3 text-center text-xs text-white/70">
          {safeType === "video" ? "Tap outside to close." : "Double-tap to zoom. Tap outside to close."}
        </p>
      </div>
    </div>
  );

  // Render into document.body so `position: fixed` is never affected by transformed ancestors.
  return createPortal(modal, document.body);
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 stroke-current" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}
