const express = require("express");
const { pool } = require("../config/db");
const { authRequired } = require("../middleware/auth");

const router = express.Router();
const MAX_STORY_MEDIA_URL_LENGTH = 2000;

function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function isSafeMediaUrl(value) {
  try {
    const parsed = new URL(String(value || "").trim());
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

async function cleanupExpiredStories() {
  await pool.query("DELETE FROM stories WHERE created_at < (NOW() - INTERVAL 24 HOUR)");
}

router.get("/", authRequired, async (req, res) => {
  try {
    await cleanupExpiredStories();

    const [rows] = await pool.query(
      `SELECT s.id, s.user_id, s.media_type, s.media_url, s.created_at,
              u.name AS user_name, u.username AS user_username, u.avatar AS user_avatar,
              sv.id AS seen_id
       FROM stories s
       JOIN users u ON u.id = s.user_id
       LEFT JOIN story_views sv ON sv.story_id = s.id AND sv.viewer_id = ?
       LEFT JOIN user_blocks b1 ON b1.blocker_id = ? AND b1.blocked_id = s.user_id
       LEFT JOIN user_blocks b2 ON b2.blocker_id = s.user_id AND b2.blocked_id = ?
       WHERE s.created_at >= (NOW() - INTERVAL 24 HOUR)
         AND b1.id IS NULL
         AND b2.id IS NULL
       ORDER BY s.created_at ASC`,
      [req.user.id, req.user.id, req.user.id],
    );

    return res.json({
      stories: rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        userName: row.user_name,
        username: row.user_username,
        userAvatar: row.user_avatar,
        mediaType: row.media_type,
        mediaUrl: row.media_url,
        createdAt: row.created_at,
        seen: Boolean(row.seen_id),
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not fetch stories.", error: error.message });
  }
});

router.post("/", authRequired, async (req, res) => {
  const { mediaType, mediaUrl } = req.body;
  const safeMediaType = String(mediaType || "").toLowerCase();
  const safeMediaUrl = String(mediaUrl || "").trim();

  if (!["image", "video"].includes(safeMediaType)) {
    return res.status(400).json({ message: "Invalid media type." });
  }
  if (!safeMediaUrl) {
    return res.status(400).json({ message: "Story media URL is required." });
  }
  if (safeMediaUrl.length > MAX_STORY_MEDIA_URL_LENGTH) {
    return res.status(400).json({ message: "Story media URL is too long." });
  }
  if (!isSafeMediaUrl(safeMediaUrl)) {
    return res.status(400).json({ message: "Invalid story media URL." });
  }

  try {
    await cleanupExpiredStories();

    const [insertResult] = await pool.query(
      "INSERT INTO stories (user_id, media_type, media_url) VALUES (?, ?, ?)",
      [req.user.id, safeMediaType, safeMediaUrl],
    );

    return res.status(201).json({ id: insertResult.insertId, message: "Story created." });
  } catch (error) {
    return res.status(500).json({ message: "Could not create story.", error: error.message });
  }
});

router.post("/:storyId/seen", authRequired, async (req, res) => {
  const storyId = parsePositiveInt(req.params.storyId);
  if (!storyId) {
    return res.status(400).json({ message: "Invalid story id." });
  }

  try {
    const [existing] = await pool.query("SELECT id, user_id FROM stories WHERE id = ? LIMIT 1", [storyId]);
    if (!existing.length) {
      return res.status(404).json({ message: "Story not found." });
    }
    const storyOwnerId = Number(existing[0].user_id);

    const [blockedRows] = await pool.query(
      `SELECT id
       FROM user_blocks
       WHERE (blocker_id = ? AND blocked_id = ?)
          OR (blocker_id = ? AND blocked_id = ?)
       LIMIT 1`,
      [req.user.id, storyOwnerId, storyOwnerId, req.user.id],
    );
    if (blockedRows.length) {
      return res.status(403).json({ message: "You cannot view this story." });
    }

    await pool.query(
      `INSERT INTO story_views (story_id, viewer_id)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE seen_at = CURRENT_TIMESTAMP`,
      [storyId, req.user.id],
    );

    return res.json({ message: "Story marked as seen." });
  } catch (error) {
    return res.status(500).json({ message: "Could not mark story as seen.", error: error.message });
  }
});

module.exports = router;
