const fs = require("fs/promises");
const path = require("path");
const QRCode = require("qrcode");
const {
  CHECKIN_BASE_URL,
  QR_UPLOAD_DIR,
  QR_PUBLIC_URL,
  QR_PUBLIC_PATH,
} = require("../config/appConfig");

const trimTrailingSlash = (value = "") =>
  value.endsWith("/") ? value.replace(/\/+$/, "") : value;

function buildCheckinUrl(guestUuid, baseUrl = CHECKIN_BASE_URL) {
  const normalizedBase = trimTrailingSlash(baseUrl || CHECKIN_BASE_URL);
  return `${normalizedBase}/checkin.html?code=${encodeURIComponent(guestUuid)}`;
}

async function generateGuestQrDataUrl(guestUuid, baseUrl = CHECKIN_BASE_URL) {
  const checkinUrl = buildCheckinUrl(guestUuid, baseUrl);
  return QRCode.toDataURL(checkinUrl, {
    type: "image/svg+xml",
    margin: 1,
    width: 300,
  });
}

async function ensureGuestQrFile(guestUuid, baseUrl = CHECKIN_BASE_URL) {
  await fs.mkdir(QR_UPLOAD_DIR, { recursive: true });
  const fileName = `${guestUuid}.svg`;
  const filePath = path.join(QR_UPLOAD_DIR, fileName);
  const checkinUrl = buildCheckinUrl(guestUuid, baseUrl);

  const exists = await fileExists(filePath);
  if (!exists) {
    await QRCode.toFile(filePath, checkinUrl, {
      type: "svg",
      margin: 1,
      width: 300,
    });
  }

  const normalizedPublicPath = trimSlashes(QR_PUBLIC_PATH || "");
  const relativePath = normalizedPublicPath
    ? `${normalizedPublicPath}/${fileName}`
    : fileName;
  const absoluteUrl = `${trimTrailingSlash(QR_PUBLIC_URL)}/${fileName}`;

  return { url: absoluteUrl, relative: relativePath };
}

async function fileExists(targetPath) {
  try {
    await fs.access(targetPath);
    return true;
  } catch {
    return false;
  }
}

function ensureLeadingSlash(value = "") {
  return value.startsWith("/") ? value : `/${value}`;
}

function trimSlashes(value = "") {
  return value.replace(/^\/+|\/+$/g, "");
}

module.exports = { generateGuestQrDataUrl, ensureGuestQrFile };
