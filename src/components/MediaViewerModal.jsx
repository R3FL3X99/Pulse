import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

const ZOOM_SCALE = 2.5;
const DOUBLE_TAP_MS = 280;
const TAP_SLOP_PX = 12;

export function MediaViewerModal({ src, type, onClose }) {
  const safeType = type === "video" ? "video" : "image";
  const safeSrc = String(src || "");
  const title = useMemo(() => (safeType === "video" ? "View video" : "View image"), [safeType]);

  const closeBtnRef = useRef(null);
  const previouslyFocusedRef = useRef(null);

  const containerRef = useRef(null);
  const imgRef = useRef(null);

  const rafRef = useRef(0);
  const transformRef = useRef({ scale: 1, x: 0, y: 0 });
  const dragRef = useRef({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    startTx: 0,
    startTy: 0,
    moved: false,
  });
  const lastTapRef = useRef({ at: 0, x: 0, y: 0 });

  const [isZoomed, setIsZoomed] = useState(false);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!safeSrc) return undefined;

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
  }, [onClose, safeSrc]);

  useEffect(() => {
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  if (!safeSrc) return null;

  const clampTranslate = (next, nextScale = transformRef.current.scale) => {
    const container = containerRef.current;
    const img = imgRef.current;
    if (!container || !img) return next;

    const cw = container.clientWidth || 0;
    const ch = container.clientHeight || 0;
    const iw = img.clientWidth || 0; // unscaled layout size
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

  const scheduleApply = () => {
    if (rafRef.current) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const img = imgRef.current;
      if (!img) return;
      const t = transformRef.current;
      img.style.transform = `translate3d(${t.x}px, ${t.y}px, 0) scale(${t.scale})`;
    });
  };

  const setTransform = (next) => {
    const clamped = clampTranslate(next, next.scale);
    transformRef.current = clamped;
    const zoomed = clamped.scale > 1.01;
    setIsZoomed(zoomed);
    scheduleApply();
  };

  const resetTransform = () => {
    setTransform({ scale: 1, x: 0, y: 0 });
  };

  const zoomAt = (clientX, clientY) => {
    const container = containerRef.current;
    if (!container) return;

    const current = transformRef.current;
    if (current.scale > 1.01) {
      resetTransform();
      return;
    }

    const rect = container.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const dx = x - rect.width / 2;
    const dy = y - rect.height / 2;

    const nextScale = ZOOM_SCALE;
    const nextTranslate = {
      x: current.x + dx * (current.scale - nextScale),
      y: current.y + dy * (current.scale - nextScale),
    };

    setTransform({
      scale: nextScale,
      ...clampTranslate(nextTranslate, nextScale),
    });
  };

  const handlePointerDown = (event) => {
    if (safeType !== "image") return;

    // Left mouse / touch only.
    if (event.button != null && event.button !== 0) return;

    const zoomed = transformRef.current.scale > 1.01;
    if (!zoomed) return;

    event.preventDefault();
    event.stopPropagation();

    dragRef.current = {
      active: true,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTx: transformRef.current.x,
      startTy: transformRef.current.y,
      moved: false,
    };
    setDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event) => {
    if (!dragRef.current.active) return;
    if (transformRef.current.scale <= 1.01) return;

    event.preventDefault();

    const dx = event.clientX - dragRef.current.startX;
    const dy = event.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) dragRef.current.moved = true;

    const next = clampTranslate({
      x: dragRef.current.startTx + dx,
      y: dragRef.current.startTy + dy,
    });
    transformRef.current = { ...transformRef.current, ...next };
    scheduleApply();
  };

  const handlePointerUp = (event) => {
    const wasDragging = dragRef.current.active;
    const moved = dragRef.current.moved;
    dragRef.current.active = false;
    setDragging(false);
    if (wasDragging) {
      event.currentTarget.releasePointerCapture?.(event.pointerId);
    }

    // Double-tap zoom toggle (touch).
    if (safeType !== "image") return;
    if (event.pointerType !== "touch") return;
    if (moved) return;

    const now = Date.now();
    const last = lastTapRef.current;
    const delta = now - last.at;
    const dist =
      Math.hypot((event.clientX || 0) - (last.x || 0), (event.clientY || 0) - (last.y || 0)) || 0;
    lastTapRef.current = { at: now, x: event.clientX, y: event.clientY };

    if (delta > 0 && delta < DOUBLE_TAP_MS && dist < TAP_SLOP_PX) {
      zoomAt(event.clientX, event.clientY);
    }
  };

  const handleDoubleClick = (event) => {
    if (safeType !== "image") return;
    event.preventDefault();
    event.stopPropagation();
    zoomAt(event.clientX, event.clientY);
  };

  const handleWheel = (event) => {
    if (safeType !== "image") return;
    if (transformRef.current.scale <= 1.01) return;
    event.preventDefault();
    event.stopPropagation();

    const next = clampTranslate({
      x: transformRef.current.x - event.deltaX,
      y: transformRef.current.y - event.deltaY,
    });
    transformRef.current = { ...transformRef.current, ...next };
    scheduleApply();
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
              alt="Media"
              onDoubleClick={handleDoubleClick}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="max-h-[82vh] w-full select-none object-contain"
              style={{
                transform: "translate3d(0, 0, 0) scale(1)",
                transformOrigin: "center center",
                willChange: "transform",
                // If zoomed, we take over touches for pan/zoom gestures. Otherwise allow double-tap as a browser gesture.
                touchAction: isZoomed ? "none" : "manipulation",
                transition: dragging ? "none" : "transform 140ms ease-out",
              }}
              draggable="false"
              onLoad={() => {
                // Ensure the inline style is applied on initial mount.
                scheduleApply();
              }}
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

  // Render into document.body so fixed positioning is never affected by transformed ancestors.
  return createPortal(modal, document.body);
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5 stroke-current" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

