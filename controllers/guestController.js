const { getGuestProfile, getGuestQr } = require("../services/guestService");
const { CHECKIN_BASE_URL } = require("../config/appConfig");

async function getGuest(req, res) {
  try {
    const guest = await getGuestProfile(req.params.code);
    if (!guest) {
      return res.status(404).json({ ok: false, message: "Guest not found" });
    }
    res.json({ ok: true, guest });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "DB error" });
  }
}

async function getGuestQrCode(req, res) {
  try {
    const qrCode = await getGuestQr(req.params.code, CHECKIN_BASE_URL);
    if (!qrCode) {
      return res.status(404).json({ ok: false, message: "Guest not found" });
    }
    res.json({ ok: true, qr_code: qrCode });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "QR error" });
  }
}

module.exports = {
  getGuest,
  getGuestQrCode,
};
