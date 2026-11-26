const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const config = require("../config/env");
const store = require("../db/store");
const { authenticateToken } = require("../middleware/auth");
const { appEmitter, EVENTS } = require("../events/appEmitter");

const router = express.Router();
const ALLOWED_ROLES = new Set(["user", "admin"]);

function isValidEmail(email) {
  return typeof email === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * POST /api/auth/signup
 * Registers a new user with bcrypt-hashed password.
 */
router.post("/signup", async (req, res, next) => {
  try {
    const { username, email, password, role } = req.body || {};

    if (!username || typeof username !== "string" || !username.trim()) {
      return res.status(400).json({ message: "Username is required" });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ message: "Valid email is required" });
    }
    if (!password || typeof password !== "string" || password.length < 6) {
      return res.status(400).json({ message: "Password must be at least 6 characters" });
    }

    const assignedRole = role ? String(role).toLowerCase() : "user";
    if (!ALLOWED_ROLES.has(assignedRole)) {
      return res.status(400).json({ message: "Invalid role. Allowed roles: user, admin" });
    }

    const existingEmail = await store.findUserByEmail(email);
    if (existingEmail) {
      return res.status(409).json({ message: "Email is already registered" });
    }

    const existingUsername = await store.findUserByUsername(username);
    if (existingUsername) {
      return res.status(409).json({ message: "Username is already taken" });
    }

    const passwordHash = await bcrypt.hash(password, config.bcryptSaltRounds);
    const user = await store.createUser({
      username,
      email,
      passwordHash,
      role: assignedRole,
    });

    appEmitter.emit(EVENTS.USER_REGISTERED, {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role,
    });

    return res.status(201).json({
      message: "User registered",
      id: user._id,
      username: user.username,
      email: user.email,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/login
 * Verifies user credentials, signs a JWT, sets an HTTP-only cookie, and returns the token.
 */
router.post("/login", async (req, res, next) => {
  try {
    const { email, password } = req.body || {};

    if (!isValidEmail(email) || !password || typeof password !== "string") {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await store.findUserByEmail(email);
    if (!user) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const payload = {
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role,
    };

    const token = jwt.sign(payload, config.jwtSecret, {
      expiresIn: config.jwtExpiresIn,
    });

    res.cookie("token", token, {
      httpOnly: true,
      sameSite: "lax",
      maxAge: 24 * 60 * 60 * 1000,
    });

    appEmitter.emit(EVENTS.USER_LOGGED_IN, payload);

    return res.status(200).json({
      message: "Login successful",
      token,
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * POST /api/auth/logout
 * Clears the authentication cookie.
 */
router.post("/logout", (req, res) => {
  res.clearCookie("token");
  return res.status(200).json({ message: "Logged out successfully" });
});

/**
 * GET /api/auth/me
 * Returns the authenticated user's profile.
 */
router.get("/me", authenticateToken, async (req, res, next) => {
  try {
    const user = await store.findUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }
    return res.status(200).json({
      id: user._id,
      username: user.username,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
