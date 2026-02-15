const express = require("express");
const { pool } = require("../config/db");
const { authRequired } = require("../middleware/auth");

const router = express.Router();
const MAX_POST_CONTENT_LENGTH = 2200;
const MAX_COMMENT_CONTENT_LENGTH = 1000;

function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function isSafeMediaUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

router.get("/feed", authRequired, async (req, res) => {
  const tab = String(req.query.tab || "").trim().toLowerCase();
  const isFollowingTab = tab === "following";
  try {
    let rows;
    if (isFollowingTab) {
      [rows] = await pool.query(
        `SELECT p.id, p.content, p.image, p.likes_count, p.comments_count, p.shares_count, p.saves_count,
                p.created_at, u.id AS user_id, u.name, u.username, u.avatar
         FROM posts p
         JOIN users u ON u.id = p.user_id
         JOIN user_follows uf ON uf.following_id = u.id AND uf.follower_id = ?
         LEFT JOIN user_blocks b1 ON b1.blocker_id = ? AND b1.blocked_id = u.id
         LEFT JOIN user_blocks b2 ON b2.blocker_id = u.id AND b2.blocked_id = ?
         WHERE b1.id IS NULL
           AND b2.id IS NULL
         ORDER BY p.created_at DESC
         LIMIT 50`,
        [req.user.id, req.user.id, req.user.id],
      );
    } else {
      [rows] = await pool.query(
        `SELECT p.id, p.content, p.image, p.likes_count, p.comments_count, p.shares_count, p.saves_count,
                p.created_at, u.id AS user_id, u.name, u.username, u.avatar
         FROM posts p
         JOIN users u ON u.id = p.user_id
         LEFT JOIN user_blocks b1 ON b1.blocker_id = ? AND b1.blocked_id = u.id
         LEFT JOIN user_blocks b2 ON b2.blocker_id = u.id AND b2.blocked_id = ?
         WHERE b1.id IS NULL
           AND b2.id IS NULL
         ORDER BY p.created_at DESC
         LIMIT 50`,
        [req.user.id, req.user.id],
      );
    }

    return res.json({
      posts: rows.map((row) => ({
        id: row.id,
        userId: row.user_id,
        content: row.content,
        image: row.image || "",
        likes: row.likes_count,
        comments: row.comments_count,
        shares: row.shares_count,
        saves: row.saves_count,
        createdAt: row.created_at,
        name: row.name,
        username: row.username,
        avatar: row.avatar,
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not fetch feed.", error: error.message });
  }
});

router.post("/", authRequired, async (req, res) => {
  const { content, image } = req.body;
  const safeContent = String(content || "").trim();
  const safeImage = String(image || "").trim() || null;

  if (!safeContent && !safeImage) {
    return res.status(400).json({ message: "Post must include text or media." });
  }
  if (safeContent.length > MAX_POST_CONTENT_LENGTH) {
    return res.status(400).json({ message: `Post text is too long (max ${MAX_POST_CONTENT_LENGTH} characters).` });
  }
  if (!isSafeMediaUrl(safeImage)) {
    return res.status(400).json({ message: "Invalid post media URL." });
  }

  try {
    const [insertResult] = await pool.query(
      "INSERT INTO posts (user_id, content, image) VALUES (?, ?, ?)",
      [req.user.id, safeContent, safeImage],
    );

    const [rows] = await pool.query(
      "SELECT created_at FROM posts WHERE id = ? LIMIT 1",
      [insertResult.insertId],
    );

    return res.status(201).json({
      id: insertResult.insertId,
      createdAt: rows[0]?.created_at || new Date().toISOString(),
      message: "Post created.",
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not create post.", error: error.message });
  }
});

router.get("/:postId/comments", authRequired, async (req, res) => {
  const postId = parsePositiveInt(req.params.postId);
  if (!postId) {
    return res.status(400).json({ message: "Invalid post id." });
  }

  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.post_id, c.user_id, c.parent_comment_id, c.content, c.likes_count, c.created_at, c.updated_at,
              u.username, u.avatar
       FROM comments c
       JOIN users u ON u.id = c.user_id
       LEFT JOIN user_blocks b1 ON b1.blocker_id = ? AND b1.blocked_id = c.user_id
       LEFT JOIN user_blocks b2 ON b2.blocker_id = c.user_id AND b2.blocked_id = ?
       WHERE c.post_id = ?
         AND b1.id IS NULL
         AND b2.id IS NULL
       ORDER BY c.created_at ASC`,
      [req.user.id, req.user.id, postId],
    );

    return res.json({ comments: rows });
  } catch (error) {
    return res.status(500).json({ message: "Could not fetch comments.", error: error.message });
  }
});

router.post("/:postId/comments", authRequired, async (req, res) => {
  const postId = parsePositiveInt(req.params.postId);
  const { content, parentCommentId } = req.body;
  const safeContent = String(content || "").trim();
  const safeParentCommentId = parentCommentId === null || parentCommentId === undefined || parentCommentId === ""
    ? null
    : parsePositiveInt(parentCommentId);

  if (!postId) {
    return res.status(400).json({ message: "Invalid post id." });
  }
  if (!safeContent) {
    return res.status(400).json({ message: "Comment content is required." });
  }
  if (safeContent.length > MAX_COMMENT_CONTENT_LENGTH) {
    return res.status(400).json({ message: `Comment is too long (max ${MAX_COMMENT_CONTENT_LENGTH} characters).` });
  }
  if (parentCommentId !== null && parentCommentId !== undefined && parentCommentId !== "" && !safeParentCommentId) {
    return res.status(400).json({ message: "Invalid parent comment id." });
  }

  try {
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      const [postRows] = await connection.query("SELECT user_id FROM posts WHERE id = ? LIMIT 1 FOR UPDATE", [postId]);
      if (!postRows.length) {
        await connection.rollback();
        return res.status(404).json({ message: "Post not found." });
      }

      const postOwnerId = Number(postRows[0].user_id);
      const [blockedRows] = await connection.query(
        `SELECT id FROM user_blocks
         WHERE (blocker_id = ? AND blocked_id = ?)
            OR (blocker_id = ? AND blocked_id = ?)
         LIMIT 1`,
        [req.user.id, postOwnerId, postOwnerId, req.user.id],
      );
      if (blockedRows.length) {
        await connection.rollback();
        return res.status(403).json({ message: "You cannot comment on this post." });
      }

      if (safeParentCommentId) {
        const [parentRows] = await connection.query("SELECT id FROM comments WHERE id = ? AND post_id = ? LIMIT 1", [
          safeParentCommentId,
          postId,
        ]);
        if (!parentRows.length) {
          await connection.rollback();
          return res.status(400).json({ message: "Parent comment does not belong to this post." });
        }
      }

      const [insertResult] = await connection.query(
        "INSERT INTO comments (post_id, user_id, parent_comment_id, content) VALUES (?, ?, ?, ?)",
        [postId, req.user.id, safeParentCommentId, safeContent],
      );
      await connection.query("UPDATE posts SET comments_count = comments_count + 1 WHERE id = ?", [postId]);

      await connection.commit();
      return res.status(201).json({
        id: insertResult.insertId,
        message: "Comment added.",
      });
    } catch (innerError) {
      await connection.rollback();
      return res.status(500).json({ message: "Could not add comment.", error: innerError.message });
    } finally {
      connection.release();
    }
  } catch (error) {
    return res.status(500).json({ message: "Could not add comment.", error: error.message });
  }
});

module.exports = router;
