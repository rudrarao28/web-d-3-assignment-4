const http = require("http");
const path = require("path");
const express = require("express");
const { Server } = require("socket.io");

const config = require("./config/env");
const authRoutes = require("./routes/authRoutes");
const noteRoutes = require("./routes/noteRoutes");
const protectedRoutes = require("./routes/protectedRoutes");
const registerChatHandlers = require("./sockets/chatSocket");
const { notFoundHandler, errorHandler } = require("./middleware/errorHandler");

function createApp() {
  const app = express();
  const server = http.createServer(app);
  const io = new Server(server);

  // Core middleware
  app.use(express.json());
  app.use(express.urlencoded({ extended: false }));
  app.use(express.static(path.join(__dirname, "public")));

  // Health endpoint
  app.get("/api/health", (req, res) => {
    res.status(200).json({ status: "ok", uptime: process.uptime() });
  });

  // API routes
  app.use("/api/auth", authRoutes);
  app.use("/api/notes", noteRoutes);
  app.use("/api", protectedRoutes);

  // Socket.IO chat initialization
  registerChatHandlers(io);

  // Error handling
  app.use(notFoundHandler);
  app.use(errorHandler);

  return { app, server, io };
}

if (require.main === module) {
  const { server } = createApp();
  server.listen(config.port, () => {
    console.log(`[server] listening on http://localhost:${config.port}`);
  });
}

module.exports = { createApp };
