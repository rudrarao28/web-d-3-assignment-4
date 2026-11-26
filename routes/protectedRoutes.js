const express = require("express");
const store = require("../db/store");
const { authenticateToken, authorizeRoles } = require("../middleware/auth");
const { appEmitter } = require("../events/appEmitter");

const router = express.Router();

/**
 * GET /api/protected
 * Sample protected route accessible to any authenticated user.
 */
router.get("/protected", authenticateToken, (req, res) => {
  return res.status(200).json({
    message: "Access granted to protected resource",
    user: {
      id: req.user.id,
      username: req.user.username,
      email: req.user.email,
      role: req.user.role,
    },
  });
});

/**
 * GET /api/admin/dashboard
 * RBAC-protected route accessible only to users with the 'admin' role.
 */
router.get("/admin/dashboard", authenticateToken, authorizeRoles("admin"), async (req, res, next) => {
  try {
    const [users, notes] = await Promise.all([store.findAllUsers(), store.findAllNotes()]);
    return res.status(200).json({
      message: "Welcome to the Admin Dashboard",
      stats: {
        totalUsers: users.length,
        totalNotes: notes.length,
        recentEventsCount: appEmitter.recentLogs.length,
      },
      recentEvents: appEmitter.recentLogs.slice(-15),
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/admin/users
 * RBAC-protected route listing all registered users (without password hashes).
 */
router.get("/admin/users", authenticateToken, authorizeRoles("admin"), async (req, res, next) => {
  try {
    const users = await store.findAllUsers();
    return res.status(200).json(users);
  } catch (err) {
    return next(err);
  }
});

/**
 * GET /api/events/logs
 * Returns recent EventEmitter logs for authenticated users.
 */
router.get("/events/logs", authenticateToken, (req, res) => {
  return res.status(200).json(appEmitter.recentLogs);
});

module.exports = router;
