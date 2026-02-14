const { pool } = require("./db");

async function ensureIndex({ table, name, columns }) {
  const [rows] = await pool.query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND INDEX_NAME = ?
     LIMIT 1`,
    [table, name],
  );
  if (!rows.length) {
    await pool.query(`ALTER TABLE ${table} ADD INDEX ${name} (${columns})`);
  }
}

async function ensureColumn({ table, column, definition }) {
  const [rows] = await pool.query(
    `SELECT 1
     FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
     LIMIT 1`,
    [table, column],
  );
  if (!rows.length) {
    await pool.query(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

async function ensureSchema() {
  const schemaStatements = [
    "ALTER TABLE users MODIFY COLUMN avatar VARCHAR(255) NOT NULL DEFAULT 'US'",
    `CREATE TABLE IF NOT EXISTS stories (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      media_type VARCHAR(20) NOT NULL,
      media_url TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_stories_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS story_views (
      id INT AUTO_INCREMENT PRIMARY KEY,
      story_id INT NOT NULL,
      viewer_id INT NOT NULL,
      seen_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_story_view (story_id, viewer_id),
      CONSTRAINT fk_story_views_story FOREIGN KEY (story_id) REFERENCES stories(id) ON DELETE CASCADE,
      CONSTRAINT fk_story_views_viewer FOREIGN KEY (viewer_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS user_blocks (
      id INT AUTO_INCREMENT PRIMARY KEY,
      blocker_id INT NOT NULL,
      blocked_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_user_block (blocker_id, blocked_id),
      CONSTRAINT fk_user_blocks_blocker FOREIGN KEY (blocker_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_user_blocks_blocked FOREIGN KEY (blocked_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS user_follows (
      id INT AUTO_INCREMENT PRIMARY KEY,
      follower_id INT NOT NULL,
      following_id INT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_user_follow (follower_id, following_id),
      CONSTRAINT fk_user_follows_follower FOREIGN KEY (follower_id) REFERENCES users(id) ON DELETE CASCADE,
      CONSTRAINT fk_user_follows_following FOREIGN KEY (following_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS conversations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS conversation_participants (
      id INT AUTO_INCREMENT PRIMARY KEY,
      conversation_id INT NOT NULL,
      user_id INT NOT NULL,
      muted TINYINT(1) NOT NULL DEFAULT 0,
      pinned TINYINT(1) NOT NULL DEFAULT 0,
      archived TINYINT(1) NOT NULL DEFAULT 0,
      last_read_at TIMESTAMP NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      UNIQUE KEY uq_conversation_participant (conversation_id, user_id),
      KEY idx_participant_user (user_id),
      CONSTRAINT fk_conversation_participants_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
      CONSTRAINT fk_conversation_participants_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS messages (
      id INT AUTO_INCREMENT PRIMARY KEY,
      conversation_id INT NOT NULL,
      sender_id INT NOT NULL,
      content TEXT NULL,
      media_url TEXT NULL,
      media_type VARCHAR(20) NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      seen_at TIMESTAMP NULL,
      KEY idx_messages_conversation (conversation_id),
      CONSTRAINT fk_messages_conversation FOREIGN KEY (conversation_id) REFERENCES conversations(id) ON DELETE CASCADE,
      CONSTRAINT fk_messages_sender FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS password_reset_otps (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      email VARCHAR(190) NOT NULL,
      otp_hash VARCHAR(128) NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      expires_at DATETIME NOT NULL,
      consumed TINYINT(1) NOT NULL DEFAULT 0,
      consumed_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      KEY idx_password_reset_email (email),
      KEY idx_password_reset_active (email, consumed, expires_at),
      CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS email_verification_otps (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      email VARCHAR(190) NOT NULL,
      otp_hash VARCHAR(128) NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      expires_at DATETIME NOT NULL,
      consumed TINYINT(1) NOT NULL DEFAULT 0,
      consumed_at DATETIME NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      KEY idx_email_verify_otp_email (email),
      KEY idx_email_verify_otp_active (email, consumed, expires_at),
      CONSTRAINT fk_email_verify_otp_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )`,
    "ALTER TABLE messages MODIFY COLUMN content TEXT NULL",
  ];

  for (const statement of schemaStatements) {
    await pool.query(statement);
  }

  const columns = [
    { table: "users", column: "age", definition: "INT NULL" },
    { table: "users", column: "location", definition: "VARCHAR(120) NULL" },
    { table: "users", column: "website", definition: "VARCHAR(255) NULL" },
    { table: "users", column: "email_verified", definition: "TINYINT(1) NOT NULL DEFAULT 0" },
    { table: "users", column: "failed_login_attempts", definition: "INT NOT NULL DEFAULT 0" },
    { table: "users", column: "locked_until", definition: "DATETIME NULL" },
    { table: "conversation_participants", column: "pinned", definition: "TINYINT(1) NOT NULL DEFAULT 0" },
    { table: "conversation_participants", column: "archived", definition: "TINYINT(1) NOT NULL DEFAULT 0" },
    { table: "messages", column: "media_url", definition: "TEXT NULL" },
    { table: "messages", column: "media_type", definition: "VARCHAR(20) NULL" },
  ];
  for (const columnConfig of columns) {
    await ensureColumn(columnConfig);
  }

  const indexes = [
    { table: "posts", name: "idx_posts_created_at", columns: "created_at" },
    { table: "posts", name: "idx_posts_user_created", columns: "user_id, created_at" },
    { table: "comments", name: "idx_comments_post_created", columns: "post_id, created_at" },
    { table: "comments", name: "idx_comments_user_created", columns: "user_id, created_at" },
    { table: "stories", name: "idx_stories_created_at", columns: "created_at" },
    { table: "stories", name: "idx_stories_user_created", columns: "user_id, created_at" },
    { table: "story_views", name: "idx_story_views_viewer_story", columns: "viewer_id, story_id" },
    { table: "user_blocks", name: "idx_user_blocks_blocked_blocker", columns: "blocked_id, blocker_id" },
    {
      table: "conversation_participants",
      name: "idx_participant_user_archived_pinned",
      columns: "user_id, archived, pinned",
    },
    { table: "messages", name: "idx_messages_conversation_created", columns: "conversation_id, created_at, id" },
    { table: "messages", name: "idx_messages_sender_created", columns: "sender_id, created_at" },
    {
      table: "messages",
      name: "idx_messages_conversation_sender_seen",
      columns: "conversation_id, sender_id, seen_at",
    },
    { table: "password_reset_otps", name: "idx_password_reset_email_created", columns: "email, created_at" },
    { table: "email_verification_otps", name: "idx_email_verify_otp_email_created", columns: "email, created_at" },
  ];

  for (const indexConfig of indexes) {
    await ensureIndex(indexConfig);
  }
}

module.exports = { ensureSchema };
