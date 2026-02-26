const express = require("express");
const { requireAdminAuth } = require("../middleware/adminAuth");
const {
  sendInvite,
  listGuests,
  sendLucky,
  sendLuckyRound2,
  sendLucky2ManualHandler,
  createGuest,
  updateEligibility,
} = require("../controllers/adminController");

const router = express.Router();
router.use(requireAdminAuth);

router.get("/guests", listGuests);
router.post("/zns/send-invite", sendInvite);
router.post("/zns/send-lucky", sendLucky);
router.post("/zns/send-lucky-2", sendLuckyRound2);
router.post("/zns/send-lucky-2-manual", sendLucky2ManualHandler);
router.post("/guests", createGuest);
router.post("/guests/:id/eligibility", updateEligibility);

module.exports = router;
