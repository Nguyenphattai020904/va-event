const express = require("express");
const { confirm } = require("../controllers/checkinController");
const { createRateLimiter } = require("../middleware/rateLimit");

const router = express.Router();

const checkinRateLimit = createRateLimiter({
  windowMs: 60 * 1000,
  max: 120,
  message: "Too many check-in attempts, please retry later.",
});

router.post("/confirm", checkinRateLimit, confirm);

module.exports = router;
