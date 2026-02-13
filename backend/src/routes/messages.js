const express = require("express");
const { pool } = require("../config/db");
const { authRequired } = require("../middleware/auth");

const router = express.Router();
const MAX_MESSAGE_TEXT_LENGTH = 4000;
const MAX_MEDIA_URL_LENGTH = 2000;
const MAX_SEARCH_QUERY_LENGTH = 64;

function normalizeUsername(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  return raw.startsWith("@") ? raw : `@${raw}`;
}

function parsePositiveInt(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function parseBooleanInput(value) {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  return null;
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

async function resolveRecipient({ recipientId, recipientUsername }) {
  const numericId = Number(recipientId);
  if (Number.isFinite(numericId) && numericId > 0) {
    const [rows] = await pool.query("SELECT id, name, username, avatar FROM users WHERE id = ? LIMIT 1", [numericId]);
    return rows[0] || null;
  }

  const safeUsername = normalizeUsername(recipientUsername);
  if (!safeUsername) return null;
  const [rows] = await pool.query("SELECT id, name, username, avatar FROM users WHERE username = ? LIMIT 1", [safeUsername]);
  return rows[0] || null;
}

async function areBlocked(userAId, userBId) {
  const [rows] = await pool.query(
    `SELECT id
     FROM user_blocks
     WHERE (blocker_id = ? AND blocked_id = ?)
        OR (blocker_id = ? AND blocked_id = ?)
     LIMIT 1`,
    [userAId, userBId, userBId, userAId],
  );
  return Boolean(rows.length);
}

async function findDirectConversation(userAId, userBId) {
  const [rows] = await pool.query(
    `SELECT c.id
     FROM conversations c
     JOIN conversation_participants cp1 ON cp1.conversation_id = c.id
     JOIN conversation_participants cp2 ON cp2.conversation_id = c.id
     WHERE cp1.user_id = ? AND cp2.user_id = ?
       AND (
         SELECT COUNT(*)
         FROM conversation_participants cp_all
         WHERE cp_all.conversation_id = c.id
       ) = 2
     LIMIT 1`,
    [userAId, userBId],
  );
  return rows[0]?.id || null;
}

async function getPeerForConversation(conversationId, currentUserId) {
  const [rows] = await pool.query(
    `SELECT u.id, u.username
     FROM conversation_participants cp1
     JOIN users u ON u.id = cp1.user_id
     WHERE cp1.conversation_id = ?
       AND cp1.user_id <> ?
     LIMIT 1`,
    [conversationId, currentUserId],
  );
  return rows[0]?.id || null;
}

async function createDirectConversation(userAId, userBId) {
  const [result] = await pool.query("INSERT INTO conversations () VALUES ()");
  const conversationId = result.insertId;
  await pool.query(
    `INSERT INTO conversation_participants (conversation_id, user_id, last_read_at)
     VALUES (?, ?, CURRENT_TIMESTAMP), (?, ?, NULL)`,
    [conversationId, userAId, conversationId, userBId],
  );
  return conversationId;
}

router.get("/users", authRequired, async (req, res) => {
  const query = String(req.query.query || "").trim().slice(0, MAX_SEARCH_QUERY_LENGTH);
  if (query.length < 1) return res.json({ users: [] });

  try {
    const likeValue = `%${query.replace(/[%_]/g, "\\$&")}%`;
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.username, u.avatar
       FROM users u
       LEFT JOIN user_blocks b1 ON b1.blocker_id = ? AND b1.blocked_id = u.id
       LEFT JOIN user_blocks b2 ON b2.blocker_id = u.id AND b2.blocked_id = ?
       WHERE u.id <> ?
         AND b1.id IS NULL
         AND b2.id IS NULL
         AND (u.name LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\')
       ORDER BY u.name ASC
       LIMIT 12`,
      [req.user.id, req.user.id, req.user.id, likeValue, likeValue],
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
    return res.status(500).json({ message: "Could not search users.", error: error.message });
  }
});

router.get("/conversations", authRequired, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id,
              c.updated_at,
              cp_me.muted AS muted,
              cp_me.pinned AS pinned,
              cp_me.archived AS archived,
              peer.id AS peer_id,
              peer.name AS peer_name,
              peer.username AS peer_username,
              peer.avatar AS peer_avatar,
              COALESCE(NULLIF(TRIM(lm.content), ''), CASE
                WHEN lm.media_type = 'image' THEN 'Photo'
                WHEN lm.media_type = 'video' THEN 'Video'
                ELSE ''
              END) AS last_message,
              lm.created_at AS last_message_at,
              (
                SELECT COUNT(*)
                FROM messages m2
                WHERE m2.conversation_id = c.id
                  AND m2.sender_id <> ?
                  AND (cp_me.last_read_at IS NULL OR m2.created_at > cp_me.last_read_at)
              ) AS unread_count
       FROM conversation_participants cp_me
       JOIN conversations c ON c.id = cp_me.conversation_id
       JOIN conversation_participants cp_peer ON cp_peer.conversation_id = c.id AND cp_peer.user_id <> cp_me.user_id
       JOIN users peer ON peer.id = cp_peer.user_id
       LEFT JOIN user_blocks b1 ON b1.blocker_id = ? AND b1.blocked_id = peer.id
       LEFT JOIN user_blocks b2 ON b2.blocker_id = peer.id AND b2.blocked_id = ?
       LEFT JOIN messages lm ON lm.id = (
         SELECT m1.id
         FROM messages m1
         WHERE m1.conversation_id = c.id
         ORDER BY m1.created_at DESC, m1.id DESC
         LIMIT 1
       )
       WHERE cp_me.user_id = ?
         AND cp_me.archived = 0
         AND b1.id IS NULL
         AND b2.id IS NULL
       ORDER BY cp_me.pinned DESC, COALESCE(lm.created_at, c.updated_at) DESC`,
      [req.user.id, req.user.id, req.user.id, req.user.id],
    );

    return res.json({
      conversations: rows.map((row) => ({
        id: row.id,
        participants: [String(req.user.id), String(row.peer_id)],
        lastMessage: row.last_message || "",
        updatedAt: row.last_message_at || row.updated_at,
        unreadCount: Number(row.unread_count || 0),
        muted: Boolean(row.muted),
        pinned: Boolean(row.pinned),
        archived: Boolean(row.archived),
        peer: {
          id: row.peer_id,
          name: row.peer_name,
          username: row.peer_username,
          avatar: row.peer_avatar,
        },
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load conversations.", error: error.message });
  }
});

router.get("/:conversationId", authRequired, async (req, res) => {
  const conversationId = parsePositiveInt(req.params.conversationId);
  if (!conversationId) {
    return res.status(400).json({ message: "Invalid conversation id." });
  }

  try {
    const [membership] = await pool.query(
      "SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ? LIMIT 1",
      [conversationId, req.user.id],
    );
    if (!membership.length) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    const peerId = await getPeerForConversation(conversationId, req.user.id);
    if (peerId) {
      const blocked = await areBlocked(req.user.id, peerId);
      if (blocked) {
        return res.status(403).json({ message: "Conversation unavailable." });
      }
    }

    await pool.query(
      `UPDATE messages
       SET seen_at = CURRENT_TIMESTAMP
       WHERE conversation_id = ?
         AND sender_id <> ?
         AND seen_at IS NULL`,
      [conversationId, req.user.id],
    );

    const [messages] = await pool.query(
      `SELECT id, conversation_id, sender_id, content, media_url, media_type, created_at, seen_at
       FROM messages
       WHERE conversation_id = ?
       ORDER BY created_at ASC, id ASC`,
      [conversationId],
    );

    await pool.query(
      `UPDATE conversation_participants
       SET last_read_at = CURRENT_TIMESTAMP
       WHERE conversation_id = ? AND user_id = ?`,
      [conversationId, req.user.id],
    );

    return res.json({
      messages: messages.map((row) => ({
        id: row.id,
        conversationId: row.conversation_id,
        senderId: row.sender_id,
        text: row.content,
        mediaUrl: row.media_url || "",
        mediaType: row.media_type || "",
        createdAt: row.created_at,
        seen: Boolean(row.seen_at),
      })),
    });
  } catch (error) {
    return res.status(500).json({ message: "Could not load messages.", error: error.message });
  }
});

router.patch("/:conversationId/mute", authRequired, async (req, res) => {
  const conversationId = parsePositiveInt(req.params.conversationId);
  const muted = parseBooleanInput(req.body?.muted);
  if (!conversationId) {
    return res.status(400).json({ message: "Invalid conversation id." });
  }
  if (muted === null) {
    return res.status(400).json({ message: "Muted must be true or false." });
  }

  try {
    const [membership] = await pool.query(
      "SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ? LIMIT 1",
      [conversationId, req.user.id],
    );
    if (!membership.length) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    await pool.query(
      `UPDATE conversation_participants
       SET muted = ?
       WHERE conversation_id = ? AND user_id = ?`,
      [muted ? 1 : 0, conversationId, req.user.id],
    );

    return res.json({ message: muted ? "Conversation muted." : "Conversation unmuted." });
  } catch (error) {
    return res.status(500).json({ message: "Could not update mute setting.", error: error.message });
  }
});

router.patch("/:conversationId/pin", authRequired, async (req, res) => {
  const conversationId = parsePositiveInt(req.params.conversationId);
  const pinned = parseBooleanInput(req.body?.pinned);
  if (!conversationId) {
    return res.status(400).json({ message: "Invalid conversation id." });
  }
  if (pinned === null) {
    return res.status(400).json({ message: "Pinned must be true or false." });
  }

  try {
    const [membership] = await pool.query(
      "SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ? LIMIT 1",
      [conversationId, req.user.id],
    );
    if (!membership.length) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    await pool.query(
      `UPDATE conversation_participants
       SET pinned = ?
       WHERE conversation_id = ? AND user_id = ?`,
      [pinned ? 1 : 0, conversationId, req.user.id],
    );
    return res.json({ message: pinned ? "Conversation pinned." : "Conversation unpinned." });
  } catch (error) {
    return res.status(500).json({ message: "Could not update pin setting.", error: error.message });
  }
});

router.patch("/:conversationId/archive", authRequired, async (req, res) => {
  const conversationId = parsePositiveInt(req.params.conversationId);
  const archived = parseBooleanInput(req.body?.archived);
  if (!conversationId) {
    return res.status(400).json({ message: "Invalid conversation id." });
  }
  if (archived === null) {
    return res.status(400).json({ message: "Archived must be true or false." });
  }

  try {
    const [membership] = await pool.query(
      "SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ? LIMIT 1",
      [conversationId, req.user.id],
    );
    if (!membership.length) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    await pool.query(
      `UPDATE conversation_participants
       SET archived = ?
       WHERE conversation_id = ? AND user_id = ?`,
      [archived ? 1 : 0, conversationId, req.user.id],
    );
    return res.json({ message: archived ? "Conversation archived." : "Conversation unarchived." });
  } catch (error) {
    return res.status(500).json({ message: "Could not update archive setting.", error: error.message });
  }
});

router.delete("/:conversationId", authRequired, async (req, res) => {
  const conversationId = parsePositiveInt(req.params.conversationId);
  if (!conversationId) {
    return res.status(400).json({ message: "Invalid conversation id." });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [membership] = await connection.query(
      "SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ? LIMIT 1",
      [conversationId, req.user.id],
    );
    if (!membership.length) {
      await connection.rollback();
      return res.status(404).json({ message: "Conversation not found." });
    }

    await connection.query(
      "DELETE FROM conversation_participants WHERE conversation_id = ? AND user_id = ?",
      [conversationId, req.user.id],
    );

    const [remainingRows] = await connection.query(
      "SELECT COUNT(*) AS count FROM conversation_participants WHERE conversation_id = ?",
      [conversationId],
    );
    const remainingCount = Number(remainingRows[0]?.count || 0);
    if (remainingCount < 2) {
      await connection.query("DELETE FROM conversations WHERE id = ?", [conversationId]);
    }

    await connection.commit();
    return res.json({ message: "Conversation deleted." });
  } catch (error) {
    await connection.rollback();
    return res.status(500).json({ message: "Could not delete conversation.", error: error.message });
  } finally {
    connection.release();
  }
});

router.post("/", authRequired, async (req, res) => {
  const {
    conversationId: rawConversationId,
    recipientId,
    recipientUsername,
    text,
    mediaUrl,
    mediaType,
  } = req.body || {};
  const safeText = String(text || "").trim();
  const safeMediaUrl = String(mediaUrl || "").trim();
  const safeMediaType = String(mediaType || "").toLowerCase().trim();
  const conversationId = parsePositiveInt(rawConversationId);

  if (!safeText && !safeMediaUrl) {
    return res.status(400).json({ message: "Message text or media is required." });
  }
  if (safeText.length > MAX_MESSAGE_TEXT_LENGTH) {
    return res.status(400).json({ message: `Message is too long (max ${MAX_MESSAGE_TEXT_LENGTH} characters).` });
  }
  if (safeMediaUrl.length > MAX_MEDIA_URL_LENGTH) {
    return res.status(400).json({ message: "Media URL is too long." });
  }
  if (!isSafeMediaUrl(safeMediaUrl)) {
    return res.status(400).json({ message: "Invalid media URL." });
  }
  if (safeMediaUrl && !["image", "video"].includes(safeMediaType)) {
    return res.status(400).json({ message: "Invalid media type." });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    let targetConversationId = conversationId || null;

    if (targetConversationId) {
      const [membership] = await connection.query(
        "SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ? LIMIT 1",
        [targetConversationId, req.user.id],
      );
      if (!membership.length) {
        await connection.rollback();
        return res.status(404).json({ message: "Conversation not found." });
      }
      const peerId = await getPeerForConversation(targetConversationId, req.user.id);
      if (!peerId) {
        await connection.rollback();
        return res.status(404).json({ message: "Recipient not found." });
      }
      const blocked = await areBlocked(req.user.id, peerId);
      if (blocked) {
        await connection.rollback();
        return res.status(403).json({ message: "Messaging unavailable for this user." });
      }
    } else {
      const recipient = await resolveRecipient({ recipientId, recipientUsername });
      if (!recipient) {
        await connection.rollback();
        return res.status(404).json({ message: "Recipient not found." });
      }
      if (recipient.id === req.user.id) {
        await connection.rollback();
        return res.status(400).json({ message: "You cannot message yourself." });
      }

      const blocked = await areBlocked(req.user.id, recipient.id);
      if (blocked) {
        await connection.rollback();
        return res.status(403).json({ message: "Messaging unavailable for this user." });
      }

      targetConversationId = await findDirectConversation(req.user.id, recipient.id);
      if (!targetConversationId) {
        targetConversationId = await createDirectConversation(req.user.id, recipient.id);
      }
    }

    const [insertResult] = await connection.query(
      "INSERT INTO messages (conversation_id, sender_id, content, media_url, media_type) VALUES (?, ?, ?, ?, ?)",
      [targetConversationId, req.user.id, safeText || null, safeMediaUrl || null, safeMediaType || null],
    );

    await connection.query(
      "UPDATE conversations SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
      [targetConversationId],
    );
    await connection.query(
      `UPDATE conversation_participants
       SET last_read_at = CASE WHEN user_id = ? THEN CURRENT_TIMESTAMP ELSE last_read_at END
       WHERE conversation_id = ?`,
      [req.user.id, targetConversationId],
    );

    await connection.commit();

    const io = req.app.get("io");
    if (io) {
      io.to(`conversation:${targetConversationId}`).emit("dm:new-message", {
        id: insertResult.insertId,
        conversationId: targetConversationId,
        senderId: req.user.id,
        text: safeText,
        mediaUrl: safeMediaUrl,
        mediaType: safeMediaType,
        createdAt: new Date().toISOString(),
        seen: false,
      });
      const [participantRows] = await pool.query(
        "SELECT user_id FROM conversation_participants WHERE conversation_id = ?",
        [targetConversationId],
      );
      participantRows.forEach((row) => {
        io.to(`user:${row.user_id}`).emit("dm:conversation-updated", {
          conversationId: targetConversationId,
        });
      });
    }

    return res.status(201).json({
      message: "Message sent.",
      data: {
        id: insertResult.insertId,
        conversationId: targetConversationId,
        senderId: req.user.id,
        text: safeText,
        mediaUrl: safeMediaUrl,
        mediaType: safeMediaType,
        createdAt: new Date().toISOString(),
        seen: false,
      },
    });
  } catch (error) {
    await connection.rollback();
    return res.status(500).json({ message: "Could not send message.", error: error.message });
  } finally {
    connection.release();
  }
});

router.post("/:conversationId/read", authRequired, async (req, res) => {
  const conversationId = parsePositiveInt(req.params.conversationId);
  if (!conversationId) {
    return res.status(400).json({ message: "Invalid conversation id." });
  }

  try {
    const [membership] = await pool.query(
      "SELECT id FROM conversation_participants WHERE conversation_id = ? AND user_id = ? LIMIT 1",
      [conversationId, req.user.id],
    );
    if (!membership.length) {
      return res.status(404).json({ message: "Conversation not found." });
    }

    await pool.query(
      `UPDATE messages
       SET seen_at = CURRENT_TIMESTAMP
       WHERE conversation_id = ?
         AND sender_id <> ?
         AND seen_at IS NULL`,
      [conversationId, req.user.id],
    );
    await pool.query(
      `UPDATE conversation_participants
       SET last_read_at = CURRENT_TIMESTAMP
       WHERE conversation_id = ? AND user_id = ?`,
      [conversationId, req.user.id],
    );

    const io = req.app.get("io");
    if (io) {
      io.to(`conversation:${conversationId}`).emit("dm:seen", {
        conversationId,
        seenByUserId: req.user.id,
        seenAt: new Date().toISOString(),
      });
    }

    return res.json({ message: "Conversation marked as read." });
  } catch (error) {
    return res.status(500).json({ message: "Could not mark conversation as read.", error: error.message });
  }
});

module.exports = router;
