const jwt = require("jsonwebtoken");
const config = require("../config/env");
const store = require("../db/store");
const { parseCookies } = require("../middleware/auth");
const { appEmitter, EVENTS } = require("../events/appEmitter");

/**
 * Extracts JWT from Socket.IO handshake auth, Authorization header, or Cookie header.
 * @param {import("socket.io").Socket} socket
 * @returns {string|null}
 */
function extractSocketToken(socket) {
  const authToken = socket.handshake.auth && socket.handshake.auth.token;
  if (authToken && typeof authToken === "string") {
    return authToken.replace(/^Bearer\s+/i, "").trim();
  }

  const headerAuth = socket.handshake.headers && socket.handshake.headers.authorization;
  if (headerAuth && typeof headerAuth === "string" && headerAuth.startsWith("Bearer ")) {
    return headerAuth.slice(7).trim();
  }

  const cookies = parseCookies(socket.handshake.headers && socket.handshake.headers.cookie);
  if (cookies.token) {
    return cookies.token;
  }

  return null;
}

/**
 * Configures Socket.IO authentication middleware and real-time chat event handlers.
 * @param {import("socket.io").Server} io
 */
function registerChatHandlers(io) {
  // Authenticate every WebSocket/Socket.IO connection using JWT
  io.use((socket, next) => {
    const token = extractSocketToken(socket);
    if (!token) {
      return next(new Error("Authentication error: No token provided"));
    }

    try {
      const decoded = jwt.verify(token, config.jwtSecret);
      socket.user = decoded;
      return next();
    } catch {
      return next(new Error("Authentication error: Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    console.log(`User connected: ${socket.id}`);

    const handleJoinRoom = async (roomInput) => {
      const roomName =
        typeof roomInput === "string" && roomInput.trim()
          ? roomInput.trim()
          : "general";

      if (socket.currentRoom && socket.currentRoom !== roomName) {
        socket.leave(socket.currentRoom);
      }

      socket.join(roomName);
      socket.currentRoom = roomName;
      console.log(`${socket.id} joined room ${roomName}`);

      const history = await store.getMessagesByRoom(roomName);
      socket.emit("roomHistory", { room: roomName, messages: history });

      socket.to(roomName).emit("systemMessage", {
        room: roomName,
        message: `${socket.user.username} joined room ${roomName}`,
        timestamp: new Date().toISOString(),
      });
    };

    const handleChatMessage = async (payload) => {
      const text =
        typeof payload === "string"
          ? payload.trim()
          : String((payload && (payload.message ?? payload.text)) || "").trim();

      if (!text) return;

      const room =
        payload && typeof payload === "object" && typeof payload.room === "string" && payload.room.trim()
          ? payload.room.trim()
          : socket.currentRoom || "general";

      if (!socket.rooms.has(room)) {
        socket.join(room);
        socket.currentRoom = room;
        console.log(`${socket.id} joined room ${room}`);
      }

      const username = socket.user.username;
      console.log(`[${room}] ${username}: ${text}`);

      const entry = await store.saveMessage({
        room,
        username,
        userId: socket.user.id,
        message: text,
      });

      appEmitter.emit(EVENTS.CHAT_MESSAGE, {
        room,
        username,
        message: text,
      });

      io.to(room).emit("chatMessage", entry);
    };

    socket.on("joinRoom", handleJoinRoom);
    socket.on("join_room", handleJoinRoom);
    socket.on("chatMessage", handleChatMessage);
    socket.on("message", handleChatMessage);

    socket.on("disconnect", () => {
      console.log(`User disconnected: ${socket.id}`);
    });
  });
}

module.exports = registerChatHandlers;
