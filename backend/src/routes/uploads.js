const express = require("express");
const multer = require("multer");
const { authRequired } = require("../middleware/auth");
const { cloudinary } = require("../config/cloudinary");
const { log, serializeError } = require("../utils/logger");

const router = express.Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 25 * 1024 * 1024,
  },
});
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

function uploadBufferToCloudinary(fileBuffer, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) => {
      if (error) return reject(error);
      return resolve(result);
    });

    stream.end(fileBuffer);
  });
}

router.post("/", authRequired, upload.single("file"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ message: "No file uploaded." });
  }

  const mimeType = req.file.mimetype || "";
  const isImage = mimeType.startsWith("image/");
  const isVideo = mimeType.startsWith("video/");

  if ((!isImage && !isVideo) || !ALLOWED_MIME_TYPES.has(mimeType)) {
    return res.status(400).json({ message: "Only image and video files are supported." });
  }

  try {
    log("info", "upload.start", {
      requestId: req.requestId,
      userId: String(req.user?.id || ""),
      mimeType,
      bytes: req.file.size,
    });

    const result = await uploadBufferToCloudinary(req.file.buffer, {
      folder: "pulse/posts",
      resource_type: "auto",
    });

    log("info", "upload.finish", {
      requestId: req.requestId,
      userId: String(req.user?.id || ""),
      resourceType: result.resource_type,
      bytes: req.file.size,
    });

    return res.status(201).json({
      url: result.secure_url,
      publicId: result.public_id,
      resourceType: result.resource_type,
      format: result.format,
    });
  } catch (error) {
    log("error", "upload.failed", {
      requestId: req.requestId,
      userId: String(req.user?.id || ""),
      error: serializeError(error),
    });
    return res.status(500).json({ message: "Upload failed.", error: error.message });
  }
});

// Multer errors (like file size) do not reach the try/catch in the route handler.
router.use((error, _req, res, next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ message: "File too large. Max upload size is 25MB." });
    }
    return res.status(400).json({ message: "Upload failed.", error: error.message });
  }
  return next(error);
});

module.exports = router;
