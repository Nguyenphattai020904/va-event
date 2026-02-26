function getBearerToken(authorizationHeader = "") {
  const [type, token] = authorizationHeader.trim().split(/\s+/);
  if (!type || type.toLowerCase() !== "bearer" || !token) {
    return null;
  }
  return token;
}

function requireAdminAuth(req, res, next) {
  const configuredSecret = process.env.ADMIN_SECRET;
  if (!configuredSecret) {
    return res.status(500).json({ ok: false, message: "ADMIN_SECRET not configured" });
  }

  const token = getBearerToken(req.get("authorization") || "");
  if (!token) {
    return res.status(401).json({ ok: false, message: "Missing bearer token" });
  }

  if (token !== configuredSecret) {
    return res.status(403).json({ ok: false, message: "Forbidden" });
  }

  return next();
}

module.exports = { requireAdminAuth };
