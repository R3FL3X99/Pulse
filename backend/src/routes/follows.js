const express = require("express");
const { pool } = require("../config/db");
const { authRequired } = require("../middleware/auth");

const router = express.Router();

function normalizeUsername(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return raw.startsWith("@") ? raw : `@${raw}`;
}

async function resolveTargetUserId({ followingUserId, followingUsername }) {
  const numericId = Number(followingUserId);
  if (Number.isInteger(numericId) && numericId > 0) {
    const [rows] = await pool.query("SELECT id FROM users WHERE id = ? LIMIT 1", [numericId]);
    return rows[0]?.id || null;
  }

  const safeUsername = normalizeUsername(followingUsername);
  if (!safeUsername) return null;
  const [rows] = await pool.query("SELECT id FROM users WHERE username = ? LIMIT 1", [safeUsername]);
  return rows[0]?.id || null;
}

router.get("/", authRequired, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT uf.follower_id, uf.following_id, uf.created_at, u.username AS following_username
       FROM user_follows uf
       JOIN users u ON u.id = uf.following_id
       WHERE uf.follower_id = ?
       ORDER BY uf.created_at DESC`,
      [req.user.id],
    );

    return res.json({
      follows: rows.map((row) => ({
        followerId: row.follower_id,
        followingId: row.following_id,
        followingUsername: row.following_username,
        createdAt: row.created_at,
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not fetch follows.", error: error.message });
  }
});

router.post("/", authRequired, async (req, res) => {
  const { followingUserId, followingUsername } = req.body || {};
  try {
    const targetUserId = await resolveTargetUserId({ followingUserId, followingUsername });
    if (!targetUserId) {
      return res.status(404).json({ message: "User not found." });
    }
    if (targetUserId === req.user.id) {
      return res.status(400).json({ message: "You cannot follow yourself." });
    }

    const [blockedRows] = await pool.query(
      `SELECT id
       FROM user_blocks
       WHERE (blocker_id = ? AND blocked_id = ?)
          OR (blocker_id = ? AND blocked_id = ?)
       LIMIT 1`,
      [req.user.id, targetUserId, targetUserId, req.user.id],
    );
    if (blockedRows.length) {
      return res.status(403).json({ message: "You cannot follow this user." });
    }

    await pool.query(
      `INSERT INTO user_follows (follower_id, following_id)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE created_at = created_at`,
      [req.user.id, targetUserId],
    );

    const [userRows] = await pool.query("SELECT username FROM users WHERE id = ? LIMIT 1", [targetUserId]);
    return res.status(201).json({
      follow: {
        followerId: req.user.id,
        followingId: targetUserId,
        followingUsername: userRows[0]?.username || "",
        createdAt: new Date().toISOString(),
      },
      message: "User followed.",
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not follow user.", error: error.message });
  }
});

router.delete("/:userId", authRequired, async (req, res) => {
  const targetUserId = Number(req.params.userId);
  if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
    return res.status(400).json({ message: "Invalid user id." });
  }

  try {
    await pool.query("DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?", [req.user.id, targetUserId]);
    return res.json({ message: "User unfollowed." });
  } catch (error) {
    return res.status(500).json({ message: "Could not unfollow user.", error: error.message });
  }
});

module.exports = router;
