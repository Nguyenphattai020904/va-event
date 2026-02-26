function normalizePhone(phone) {
  if (!phone) return null;
  let normalized = phone.replace(/[^0-9]/g, "");
  if (normalized.startsWith("0")) {
    normalized = "84" + normalized.slice(1);
  }
  if (!normalized.startsWith("84")) {
    normalized = "84" + normalized;
  }
  return normalized;
}

function maskPhone(phone) {
  if (!phone) return "";
  const digits = phone.replace(/[^0-9]/g, "");
  if (digits.length <= 3) return digits;
  const visible = digits.slice(-3);
  const maskedPrefix = "X".repeat(digits.length - 3);
  return maskedPrefix + visible;
}

module.exports = { normalizePhone, maskPhone };
