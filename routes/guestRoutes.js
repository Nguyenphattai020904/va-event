const express = require("express");
const {
  getGuest,
  getGuestQrCode,
} = require("../controllers/guestController");

const router = express.Router();

router.get("/:code", getGuest);
router.get("/:code/qr", getGuestQrCode);

module.exports = router;
