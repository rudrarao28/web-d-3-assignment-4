const path = require("path");
const dotenv = require("dotenv");

dotenv.config();

const config = {
  port: Number(process.env.PORT) || 5000,
  jwtSecret: process.env.JWT_SECRET || "fallback_dev_secret_change_me",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || "1d",
  bcryptSaltRounds: Number(process.env.BCRYPT_SALT_ROUNDS) || 10,
  dataDir: path.resolve(process.cwd(), process.env.DATA_DIR || "./data"),
};

if (!process.env.JWT_SECRET) {
  console.warn("[config] Warning: JWT_SECRET is not set in .env; using fallback development secret.");
}

module.exports = config;
