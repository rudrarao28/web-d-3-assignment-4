const jwt = require("jsonwebtoken");
const config = require("../config/env");
const { appEmitter, EVENTS } = require("../events/appEmitter");

/**
 * Parses an HTTP Cookie header string into a key-value map without external dependencies.
 * @param {string|undefined} cookieHeader
 * @returns {Record<string, string>}
 */
function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== "string") {
    return cookies;
  }

  for (const pair of cookieHeader.split(";")) {
    const idx = pair.indexOf("=");
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch {
        cookies[key] = val;
      }
    }
  }
  return cookies;
}

/**
 * Extracts a JWT from either the Authorization Bearer header or the `token` cookie.
 * @param {import("express").Request} req
 * @returns {string|null}
 */
function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }

  const cookies = parseCookies(req.headers.cookie);
  if (cookies.token) {
    return cookies.token;
  }

  return null;
}

/**
 * Verifies the JWT and attaches decoded user payload to `req.user`.
 */
function authenticateToken(req, res, next) {
  const token = extractToken(req);

  if (!token) {
    appEmitter.emit(EVENTS.AUTH_DENIED, {
      path: req.originalUrl,
      reason: "No token provided",
    });
    return res.status(403).json({ message: "No token provided" });
  }

  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    req.user = decoded;
    return next();
  } catch {
    appEmitter.emit(EVENTS.AUTH_DENIED, {
      path: req.originalUrl,
      reason: "Invalid or expired token",
    });
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

/**
 * Role-Based Access Control (RBAC) middleware.
 * Restricts route access to users possessing one of the specified roles.
 * @param {...string} allowedRoles
 */
function authorizeRoles(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      appEmitter.emit(EVENTS.AUTH_DENIED, {
        path: req.originalUrl,
        reason: `Role '${req.user ? req.user.role : "none"}' lacks access (requires: ${allowedRoles.join(", ")})`,
      });
      return res.status(403).json({
        message: "Forbidden: insufficient role permissions",
      });
    }
    return next();
  };
}

module.exports = {
  parseCookies,
  extractToken,
  authenticateToken,
  authorizeRoles,
};
