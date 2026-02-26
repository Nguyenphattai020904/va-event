const {
  sendInviteForEvent,
  listGuestsForEvent,
  sendLuckyForGuests,
  sendLuckyForGuestsRound2,
  sendLucky2Manual,
  createManualGuest,
  setGuestEligibility,
} = require("../services/adminService");

async function sendInvite(req, res) {
  const { event_id, dry_run } = req.body;

  if (!event_id) {
    return res.status(400).json({ ok: false, message: "Missing event_id" });
  }

  try {
    const result = await sendInviteForEvent({
      eventId: event_id,
      dryRun: dry_run,
    });
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Send invite error" });
  }
}

async function listGuests(req, res) {
  const { event_id, status, q } = req.query;
  if (!event_id) {
    return res.status(400).json({ ok: false, message: "Missing event_id" });
  }

  try {
    const guests = await listGuestsForEvent(event_id, {
      status,
      q: q ? q.trim() : undefined,
    });
    res.json({ ok: true, guests });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Fetch guests error" });
  }
}

async function sendLucky(req, res) {
  const { guest_ids } = req.body;
  if (!guest_ids || !Array.isArray(guest_ids) || guest_ids.length === 0) {
    return res
      .status(400)
      .json({ ok: false, message: "Missing guest_ids array" });
  }

  try {
    const result = await sendLuckyForGuests({ guestIds: guest_ids });
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Send lucky error" });
  }
}

async function sendLuckyRound2(req, res) {
  const { guest_ids } = req.body;
  if (!guest_ids || !Array.isArray(guest_ids) || guest_ids.length === 0) {
    return res
      .status(400)
      .json({ ok: false, message: "Missing guest_ids array" });
  }

  try {
    const result = await sendLuckyForGuestsRound2({ guestIds: guest_ids });
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Send lucky round 2 error" });
  }
}

async function createGuest(req, res) {
  const {
    event_id,
    full_name,
    phone,
    department_name,
    headquarter,
    seat,
    send_zns,
    eligible_lucky,
  } = req.body;

  if (!event_id || !full_name || !phone) {
    return res
      .status(400)
      .json({ ok: false, message: "Missing required fields: event_id, full_name, phone" });
  }

  try {
    const result = await createManualGuest({
      eventId: event_id,
      full_name,
      phone,
      department_name,
      headquarter,
      seat,
      send_zns,
      eligible_lucky,
    });
    res.json({ ok: true, guest: result });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Create guest error" });
  }
}

async function updateEligibility(req, res) {
  const { eligible } = req.body;
  const guestId = Number(req.params.id);
  if (!guestId) {
    return res.status(400).json({ ok: false, message: "Missing guest id" });
  }
  const normalized =
    typeof eligible === "boolean"
      ? eligible
      : eligible === "1" || eligible === "true";

  if (eligible === undefined) {
    return res
      .status(400)
      .json({ ok: false, message: "Missing eligible flag" });
  }

  try {
    await setGuestEligibility({ guestId, eligible: normalized });
    res.json({ ok: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Update eligibility error" });
  }
}

async function sendLucky2ManualHandler(req, res) {
  const { full_name, phone, headquarter, lucky_number, event_id } = req.body;

  if (!full_name || !phone || !lucky_number || !event_id) {
    return res.status(400).json({
      ok: false,
      message: "Missing required fields: event_id, full_name, phone, lucky_number",
    });
  }

  try {
    const result = await sendLucky2Manual({
      full_name,
      phone,
      headquarter,
      lucky_number,
      event_id,
    });
    res.json(result);
  } catch (err) {
    console.error(err);
    res
      .status(500)
      .json({ ok: false, message: err.message || "Send lucky 2 manual error" });
  }
}

module.exports = {
  sendInvite,
  listGuests,
  sendLucky,
  sendLuckyRound2,
  sendLucky2ManualHandler,
  createGuest,
  updateEligibility,
};
