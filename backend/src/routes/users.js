const express = require("express");
const { pool } = require("../config/db");
const { authRequired } = require("../middleware/auth");

const router = express.Router();

function parseLimit(value, fallback = 10) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(50, Math.max(1, Math.floor(num)));
}

router.get("/suggestions", authRequired, async (req, res) => {
  const limit = parseLimit(req.query.limit, 10);
  const userId = Number(req.user?.id);
  if (!Number.isFinite(userId) || userId <= 0) {
    return res.status(401).json({ message: "Invalid auth token." });
  }

  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.username, u.avatar
       FROM users u
       LEFT JOIN user_follows uf ON uf.follower_id = ? AND uf.following_id = u.id
       LEFT JOIN user_blocks b1 ON b1.blocker_id = ? AND b1.blocked_id = u.id
       LEFT JOIN user_blocks b2 ON b2.blocker_id = u.id AND b2.blocked_id = ?
       WHERE u.id <> ?
         AND uf.id IS NULL
         AND b1.id IS NULL
         AND b2.id IS NULL
       ORDER BY u.id DESC
       LIMIT ?`,
      [userId, userId, userId, userId, limit],
    );

    return res.json({
      users: rows.map((row) => ({
        id: row.id,
        name: row.name,
        username: row.username,
        avatar: row.avatar,
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load suggestions.", error: error.message });
  }
});

module.exports = router;

