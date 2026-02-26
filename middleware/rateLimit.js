function createRateLimiter({ windowMs, max, message }) {
  const buckets = new Map();

  return function rateLimit(req, res, next) {
    const now = Date.now();
    const key = `${req.ip}:${req.path}`;
    const entry = buckets.get(key);

    if (!entry || now > entry.resetAt) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }

    entry.count += 1;
    if (entry.count > max) {
      const retryAfterSeconds = Math.ceil((entry.resetAt - now) / 1000);
      res.set("Retry-After", String(Math.max(retryAfterSeconds, 1)));
      return res.status(429).json({ ok: false, message: message || "Too many requests" });
    }

    return next();
  };
}

module.exports = { createRateLimiter };
