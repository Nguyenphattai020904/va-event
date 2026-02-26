require("dotenv").config();
const path = require("path");

const PORT = process.env.PORT || 3000;
const DEFAULT_BASE_URL = `http://localhost:${PORT}`;

const CHECKIN_BASE_URL =
  process.env.CHECKIN_BASE_URL || DEFAULT_BASE_URL;

const API_BASE_URL = process.env.API_BASE_URL || "";

const PUBLIC_BASE_URL =
  process.env.PUBLIC_BASE_URL || CHECKIN_BASE_URL;

const trimTrailingSlash = (value = "") =>
  value.endsWith("/") ? value.replace(/\/+$/, "") : value;

const ensureLeadingSlash = (value = "") =>
  value.startsWith("/") ? value : `/${value}`;

const ROOT_DIR = path.join(__dirname, "..");

const QR_UPLOAD_DIR =
  process.env.QR_UPLOAD_DIR ||
  path.join(ROOT_DIR, "public", "uploads");

const QR_PUBLIC_PATH = ensureLeadingSlash(
  process.env.QR_PUBLIC_PATH || "/uploads"
);

const QR_PUBLIC_URL = `${trimTrailingSlash(PUBLIC_BASE_URL)}${QR_PUBLIC_PATH}`;

module.exports = {
  PORT,
  CHECKIN_BASE_URL,
  API_BASE_URL,
  PUBLIC_BASE_URL,
  QR_UPLOAD_DIR,
  QR_PUBLIC_PATH,
  QR_PUBLIC_URL,
};
