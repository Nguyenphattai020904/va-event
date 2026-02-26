const { registerFollowerGuest } = require("../services/adminService");

async function handleZaloFollow(req, res) {
  const { secret, event_id, full_name, phone, department_name, headquarter } = req.body || {};

  if (!secret || secret !== process.env.ZALO_WEBHOOK_SECRET) {
    return res.status(403).json({ ok: false, message: "Forbidden" });
  }

  if (!event_id || !full_name || !phone) {
    return res
      .status(400)
      .json({ ok: false, message: "Missing event_id, full_name or phone" });
  }

  try {
    const result = await registerFollowerGuest({
      eventId: event_id,
      full_name,
      phone,
      department_name,
      headquarter,
    });
    res.json({ ok: true, guest: result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Webhook error" });
  }
}

module.exports = { handleZaloFollow };
