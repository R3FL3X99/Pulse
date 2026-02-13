require("dotenv").config();
const bcrypt = require("bcryptjs");
const { pool } = require("../src/config/db");

const DEMO_PASSWORD = "demo12345";

const demoUsers = [
  {
    name: "Demo User",
    username: "@demo",
    email: "demo@pulse.app",
    avatar:
      "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=400&q=80",
    bio: "Building Pulse one feature at a time.",
    age: 24,
    location: "Lagos",
    website: "https://pulse.app/demo",
  },
  {
    name: "Nora Blake",
    username: "@norablake",
    email: "nora@pulse.app",
    avatar:
      "https://images.unsplash.com/photo-1542206395-9feb3edaa68d?auto=format&fit=crop&w=400&q=80",
    bio: "UI designer, coffee fan, and weekend photographer.",
    age: 27,
    location: "London",
    website: "https://pulse.app/nora",
  },
  {
    name: "Jay Carter",
    username: "@jaycarter",
    email: "jay@pulse.app",
    avatar:
      "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?auto=format&fit=crop&w=400&q=80",
    bio: "Frontend engineer and open-source contributor.",
    age: 29,
    location: "New York",
    website: "https://pulse.app/jay",
  },
];

async function upsertUser(connection, user, passwordHash) {
  const [existingRows] = await connection.query("SELECT id FROM users WHERE email = ? LIMIT 1", [user.email]);

  if (existingRows.length) {
    const existingId = existingRows[0].id;
    await connection.query(
      `UPDATE users
       SET name = ?, username = ?, password_hash = ?, avatar = ?, bio = ?, email_verified = 1, age = ?, location = ?, website = ?
       WHERE id = ?`,
      [
        user.name,
        user.username,
        passwordHash,
        user.avatar,
        user.bio,
        user.age,
        user.location,
        user.website,
        existingId,
      ],
    );
    return existingId;
  }

  const [insertResult] = await connection.query(
    `INSERT INTO users (name, username, email, password_hash, avatar, bio, email_verified, age, location, website)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`,
    [
      user.name,
      user.username,
      user.email,
      passwordHash,
      user.avatar,
      user.bio,
      user.age,
      user.location,
      user.website,
    ],
  );

  return insertResult.insertId;
}

async function run() {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
    const userIds = {};

    for (const user of demoUsers) {
      const userId = await upsertUser(connection, user, passwordHash);
      userIds[user.username] = userId;
    }

    const targetUserIds = Object.values(userIds);
    if (targetUserIds.length) {
      await connection.query(
        `DELETE c FROM comments c
         JOIN posts p ON p.id = c.post_id
         WHERE p.user_id IN (?)`,
        [targetUserIds],
      );
      await connection.query("DELETE FROM posts WHERE user_id IN (?)", [targetUserIds]);
    }

    const now = Date.now();
    const postsSeed = [
      {
        userId: userIds["@demo"],
        content: "Just pushed a new profile edit flow. What feature should I build next?",
        image:
          "https://images.unsplash.com/photo-1515879218367-8466d910aaa4?auto=format&fit=crop&w=1200&q=80",
        likes: 44,
        shares: 6,
        saves: 9,
        offsetHours: 2,
      },
      {
        userId: userIds["@norablake"],
        content: "Exploring clean white UI with stronger spacing and typography contrast.",
        image:
          "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1200&q=80",
        likes: 31,
        shares: 4,
        saves: 5,
        offsetHours: 5,
      },
      {
        userId: userIds["@jaycarter"],
        content: "Shipped comment page navigation. The UX feels much smoother now.",
        image: "",
        likes: 27,
        shares: 3,
        saves: 4,
        offsetHours: 8,
      },
    ];

    const insertedPostIds = [];
    for (const post of postsSeed) {
      const createdAt = new Date(now - post.offsetHours * 60 * 60 * 1000);
      const [result] = await connection.query(
        `INSERT INTO posts (user_id, content, image, likes_count, comments_count, shares_count, saves_count, created_at)
         VALUES (?, ?, ?, ?, 0, ?, ?, ?)`,
        [post.userId, post.content, post.image || null, post.likes, post.shares, post.saves, createdAt],
      );
      insertedPostIds.push(result.insertId);
    }

    const commentsSeed = [
      {
        postId: insertedPostIds[0],
        userId: userIds["@norablake"],
        content: "Love this. Maybe add story reactions next.",
      },
      {
        postId: insertedPostIds[0],
        userId: userIds["@jaycarter"],
        content: "A quick notifications page would be fire.",
      },
      {
        postId: insertedPostIds[1],
        userId: userIds["@demo"],
        content: "That spacing looks super clean.",
      },
      {
        postId: insertedPostIds[2],
        userId: userIds["@demo"],
        content: "Nice work. The comment flow feels closer to Instagram now.",
      },
    ];

    for (const comment of commentsSeed) {
      await connection.query(
        "INSERT INTO comments (post_id, user_id, parent_comment_id, content, likes_count) VALUES (?, ?, NULL, ?, 0)",
        [comment.postId, comment.userId, comment.content],
      );
    }

    await connection.query(
      `UPDATE posts p
       SET comments_count = (
         SELECT COUNT(*) FROM comments c WHERE c.post_id = p.id
       )
       WHERE p.id IN (?)`,
      [insertedPostIds],
    );

    await connection.commit();

    // eslint-disable-next-line no-console
    console.log("Demo data seeded successfully.");
    // eslint-disable-next-line no-console
    console.log("Login with:");
    // eslint-disable-next-line no-console
    console.log("Email: demo@pulse.app");
    // eslint-disable-next-line no-console
    console.log(`Password: ${DEMO_PASSWORD}`);
  } catch (error) {
    await connection.rollback();
    // eslint-disable-next-line no-console
    console.error("Seeding failed:", error.message);
    process.exitCode = 1;
  } finally {
    connection.release();
    await pool.end();
  }
}

run();
