import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export function MediaViewerModal({ src, type, onClose }) {
  const [scale, setScale] = useState(1);
  const [translate, setTranslate] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);

  const lastTapRef = useRef({ at: 0, x: 0, y: 0 });
  const dragRef = useRef({ active: false, startX: 0, startY: 0, startTx: 0, startTy: 0 });

  const closeBtnRef = useRef(null);
  const previouslyFocusedRef = useRef(null);
  const containerRef = useRef(null);
  const imgRef = useRef(null);

  const safeType = type === "video" ? "video" : "image";
  const safeSrc = String(src || "");
  const title = useMemo(() => (safeType === "video" ? "View video" : "View image"), [safeType]);
  const ZOOM_SCALE = 2.5;
  const isZoomed = scale > 1.01;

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

  const clampTranslate = (next, nextScale = scale) => {
    const container = containerRef.current;
    const img = imgRef.current;
    if (!container || !img) return next;

    const cw = container.clientWidth || 0;
    const ch = container.clientHeight || 0;
    const iw = img.clientWidth || 0;
    const ih = img.clientHeight || 0;
    if (!cw || !ch || !iw || !ih) return next;

    const scaledW = iw * nextScale;
    const scaledH = ih * nextScale;
    const maxX = Math.max(0, (scaledW - cw) / 2);
    const maxY = Math.max(0, (scaledH - ch) / 2);

    return {
      x: Math.min(maxX, Math.max(-maxX, next.x)),
      y: Math.min(maxY, Math.max(-maxY, next.y)),
    };
  };

  const toggleZoomAt = (clientX, clientY) => {
    const container = containerRef.current;
    if (!container) return;

    if (isZoomed) {
      setScale(1);
      setTranslate({ x: 0, y: 0 });
      return;
    }

    const rect = container.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const dx = x - rect.width / 2;
    const dy = y - rect.height / 2;

    const nextScale = ZOOM_SCALE;
    // Keep the tapped point under the cursor when zooming in.
    const nextTranslate = {
      x: translate.x + dx * (scale - nextScale),
      y: translate.y + dy * (scale - nextScale),
    };

    setScale(nextScale);
    setTranslate(clampTranslate(nextTranslate, nextScale));
  };

  const handleDoubleClick = (event) => {
    event.preventDefault();
    event.stopPropagation();
    toggleZoomAt(event.clientX, event.clientY);
  };

  const handlePointerDown = (event) => {
    if (!isZoomed) return;
    if (event.button != null && event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    setDragging(true);
    dragRef.current = {
      active: true,
      startX: event.clientX,
      startY: event.clientY,
      startTx: translate.x,
      startTy: translate.y,
    };
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event) => {
    if (!dragRef.current.active || !isZoomed) return;
    event.preventDefault();
    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    const next = clampTranslate({ x: dragRef.current.startTx + dx, y: dragRef.current.startTy + dy });
    setTranslate(next);
  };

  const handlePointerUp = (event) => {
    if (dragRef.current.active) {
      dragRef.current.active = false;
      setDragging(false);
      event.currentTarget.releasePointerCapture?.(event.pointerId);
      return;
    }

    // Double-tap (mobile) to zoom at the tap point.
    if (event.pointerType !== "touch") return;
    const now = Date.now();
    const last = lastTapRef.current;
    const delta = now - last.at;
    lastTapRef.current = { at: now, x: event.clientX, y: event.clientY };
    if (delta > 0 && delta < 280) {
      toggleZoomAt(event.clientX, event.clientY);
    }
  };

  const handleWheel = (event) => {
    if (!isZoomed) return;
    event.preventDefault();
    event.stopPropagation();
    const next = clampTranslate({ x: translate.x - event.deltaX, y: translate.y - event.deltaY });
    setTranslate(next);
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
          <div
            ref={containerRef}
            className={`w-full overflow-hidden rounded-2xl bg-black shadow-[0_30px_90px_-55px_rgba(0,0,0,0.75)] ${
              isZoomed ? "cursor-grab" : ""
            } ${dragging ? "cursor-grabbing" : ""}`}
            onWheel={handleWheel}
          >
            <img
              ref={imgRef}
              src={safeSrc}
              alt="Post media"
              onDoubleClick={handleDoubleClick}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="max-h-[82vh] w-full select-none object-contain transition-transform duration-150"
              style={{
                transform: `translate3d(${translate.x}px, ${translate.y}px, 0) scale(${scale})`,
                transformOrigin: "center center",
                touchAction: isZoomed ? "none" : "manipulation",
              }}
              draggable="false"
            />
          </div>
        )}

        <p className="mt-3 text-center text-xs text-white/70">
          {safeType === "video"
            ? "Tap outside to close."
            : isZoomed
              ? "Double-tap to reset. Drag to pan."
              : "Double-tap to zoom. Tap outside to close."}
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
