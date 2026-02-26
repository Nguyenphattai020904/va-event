const express = require("express");
const { handleZaloFollow } = require("../controllers/webhookController");
const { createRateLimiter } = require("../middleware/rateLimit");

const router = express.Router();

const webhookRateLimit = createRateLimiter({
  windowMs: 60 * 1000,
  max: 180,
  message: "Too many webhook requests, please retry later.",
});

router.post("/zalo/follow", webhookRateLimit, handleZaloFollow);

module.exports = router;
