const express = require("express");
const { pool } = require("../config/db");
const { authRequired } = require("../middleware/auth");

const router = express.Router();

function normalizeUsername(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return raw.startsWith("@") ? raw : `@${raw}`;
}

async function resolveTargetUserId({ blockedUserId, blockedUsername }) {
  const numericId = Number(blockedUserId);
  if (Number.isFinite(numericId) && numericId > 0) {
    const [rows] = await pool.query("SELECT id FROM users WHERE id = ? LIMIT 1", [numericId]);
    return rows[0]?.id || null;
  }

  const safeUsername = normalizeUsername(blockedUsername);
  if (!safeUsername) return null;
  const [rows] = await pool.query("SELECT id FROM users WHERE username = ? LIMIT 1", [safeUsername]);
  return rows[0]?.id || null;
}

function hasBlockTarget({ blockedUserId, blockedUsername }) {
  const hasId = Number.isFinite(Number(blockedUserId)) && Number(blockedUserId) > 0;
  const hasUsername = Boolean(normalizeUsername(blockedUsername));
  return hasId || hasUsername;
}

router.get("/", authRequired, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT ub.blocker_id, ub.blocked_id, ub.created_at,
              u.username AS blocked_username
       FROM user_blocks ub
       JOIN users u ON u.id = ub.blocked_id
       WHERE ub.blocker_id = ?
       ORDER BY ub.created_at DESC`,
      [req.user.id],
    );

    return res.json({
      blocks: rows.map((row) => ({
        blockerId: row.blocker_id,
        blockedId: row.blocked_id,
        blockedUsername: row.blocked_username,
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not fetch blocks.", error: error.message });
  }
});

router.post("/", authRequired, async (req, res) => {
  const { blockedUserId, blockedUsername } = req.body || {};
  if (!hasBlockTarget({ blockedUserId, blockedUsername })) {
    return res.status(400).json({ message: "blockedUserId or blockedUsername is required." });
  }

  try {
    const targetUserId = await resolveTargetUserId({ blockedUserId, blockedUsername });
    if (!targetUserId) {
      return res.status(404).json({ message: "User not found." });
    }
    if (targetUserId === req.user.id) {
      return res.status(400).json({ message: "You cannot block yourself." });
    }

    await pool.query(
      `INSERT INTO user_blocks (blocker_id, blocked_id)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE created_at = created_at`,
      [req.user.id, targetUserId],
    );
    await pool.query(
      `DELETE FROM user_follows
       WHERE (follower_id = ? AND following_id = ?)
          OR (follower_id = ? AND following_id = ?)`,
      [req.user.id, targetUserId, targetUserId, req.user.id],
    );

    const [userRows] = await pool.query("SELECT username FROM users WHERE id = ? LIMIT 1", [targetUserId]);

    return res.status(201).json({
      block: {
        blockerId: req.user.id,
        blockedId: targetUserId,
        blockedUsername: userRows[0]?.username || "",
        createdAt: new Date().toISOString(),
      },
      message: "User blocked.",
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not block user.", error: error.message });
  }
});

router.delete("/", authRequired, async (req, res) => {
  const { blockedUserId, blockedUsername } = req.body || {};
  if (!hasBlockTarget({ blockedUserId, blockedUsername })) {
    return res.status(400).json({ message: "blockedUserId or blockedUsername is required." });
  }

  try {
    const targetUserId = await resolveTargetUserId({ blockedUserId, blockedUsername });
    if (!targetUserId) {
      return res.status(404).json({ message: "User not found." });
    }

    await pool.query("DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?", [
      req.user.id,
      targetUserId,
    ]);

    return res.json({ message: "User unblocked." });
  } catch (error) {
    return res.status(500).json({ message: "Could not unblock user.", error: error.message });
  }
});

module.exports = router;
