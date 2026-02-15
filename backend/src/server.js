require("dotenv").config();
const http = require("http");
const jwt = require("jsonwebtoken");
const { Server } = require("socket.io");
const app = require("./app");
const { log } = require("./utils/logger");

const port = Number(process.env.PORT || 5000);

function parseAllowedOrigins() {
  const raw = process.env.CLIENT_URLS || process.env.CLIENT_URL || "";
  const parsed = raw
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  // Local dev defaults.
  const defaults = ["http://localhost:5173", "http://127.0.0.1:5173"];
  defaults.forEach((origin) => {
    if (!parsed.includes(origin)) parsed.push(origin);
  });

  return parsed;
}

const allowedOrigins = parseAllowedOrigins();
function corsOrigin(origin, callback) {
  if (!origin) return callback(null, true);
  if (allowedOrigins.includes(origin)) return callback(null, true);
  if (origin.endsWith(".vercel.app")) return callback(null, true);
  return callback(new Error("Not allowed by CORS"));
}

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: corsOrigin,
    credentials: true,
  },
});

io.use((socket, next) => {
  try {
    const authToken = socket.handshake.auth?.token;
    const headerToken = String(socket.handshake.headers.authorization || "").startsWith("Bearer ")
      ? String(socket.handshake.headers.authorization).slice(7)
      : "";
    const token = authToken || headerToken;
    if (!token) {
      return next(new Error("Missing auth token"));
    }
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    socket.user = payload;
    return next();
  } catch {
    log("warn", "socket.auth.invalid", {
      socketId: socket.id,
      ip: socket.handshake.address,
    });
    return next(new Error("Invalid auth token"));
  }
});

io.on("connection", (socket) => {
  const userId = String(socket.user?.id || "");
  log("info", "socket.connected", {
    socketId: socket.id,
    userId,
  });
  if (userId) {
    socket.join(`user:${userId}`);
  }

  socket.on("conversation:join", ({ conversationId }) => {
    const safeConversationId = Number(conversationId);
    if (!Number.isFinite(safeConversationId)) return;
    socket.join(`conversation:${safeConversationId}`);
  });

  socket.on("conversation:leave", ({ conversationId }) => {
    const safeConversationId = Number(conversationId);
    if (!Number.isFinite(safeConversationId)) return;
    socket.leave(`conversation:${safeConversationId}`);
  });

  socket.on("dm:typing", ({ conversationId, isTyping }) => {
    const safeConversationId = Number(conversationId);
    if (!Number.isFinite(safeConversationId)) return;
    socket.to(`conversation:${safeConversationId}`).emit("dm:typing", {
      conversationId: safeConversationId,
      userId: socket.user.id,
      isTyping: Boolean(isTyping),
    });
  });

  socket.on("disconnect", (reason) => {
    log("info", "socket.disconnected", {
      socketId: socket.id,
      userId,
      reason,
    });
  });
});

app.set("io", io);

server.listen(port, () => {
  log("info", "server.started", {
    port,
    url: `http://localhost:${port}`,
  });
});
