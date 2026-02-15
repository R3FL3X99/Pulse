function isImageFile(file) {
  return Boolean(file && typeof file.type === "string" && file.type.startsWith("image/"));
}

export async function optimizeUploadFile(file, options = {}) {
  if (!file) return null;
  if (!isImageFile(file)) return file;

  const {
    maxWidth = 1920,
    maxHeight = 1920,
    quality = 0.82,
    mimeType = "image/jpeg",
    minBytesToOptimize = 450 * 1024,
  } = options;

  // Small images: keep original (saves CPU/battery on mobile).
  if (file.size < minBytesToOptimize) return file;

  try {
    const bitmap = await createImageBitmap(file);
    const iw = bitmap.width || 0;
    const ih = bitmap.height || 0;
    if (!iw || !ih) return file;

    const ratio = Math.min(maxWidth / iw, maxHeight / ih, 1);
    const tw = Math.max(1, Math.round(iw * ratio));
    const th = Math.max(1, Math.round(ih * ratio));

    // If it’s already small enough, don’t waste time recompressing.
    if (ratio === 1 && file.size < 2 * 1024 * 1024) return file;

    const canvas = document.createElement("canvas");
    canvas.width = tw;
    canvas.height = th;

    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) return file;

    ctx.drawImage(bitmap, 0, 0, tw, th);

    const blob = await new Promise((resolve) => {
      canvas.toBlob(
        (b) => resolve(b),
        mimeType,
        quality,
      );
    });

    if (!blob) return file;
    if (blob.size >= file.size) return file;

    const nextName = file.name ? file.name.replace(/\.[^.]+$/, ".jpg") : "upload.jpg";
    return new File([blob], nextName, { type: mimeType, lastModified: Date.now() });
  } catch {
    return file;
  }
}

