const { confirmCheckin } = require("../services/checkinService");

async function confirm(req, res) {
  const { code } = req.body;
  if (!code) {
    return res.status(400).json({ ok: false, message: "Missing code" });
  }

  try {
    const result = await confirmCheckin(code);

    if (result.status === "NOT_FOUND") {
      return res.status(404).json({ ok: false, message: "Guest not found" });
    }

    if (result.status === "NO_LUCKY") {
      return res.status(500).json({
        ok: false,
        message: "Không tìm được số may mắn hợp lệ",
      });
    }

    const eligible =
      typeof result.guest?.eligible_lucky === "boolean"
        ? result.guest.eligible_lucky
        : undefined;

    if (result.status === "ALREADY") {
      return res.json({
        ok: true,
        lucky_number: result.luckyNumber,
        already: true,
        eligible,
      });
    }

    if (result.status === "NO_PRIZE") {
      return res.json({
        ok: true,
        lucky_number: null,
        already: false,
        eligible: false,
        message: "Khách không tham gia dự thưởng.",
      });
    }

    res.json({
      ok: true,
      lucky_number: result.luckyNumber,
      already: false,
      eligible: true,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ ok: false, message: "Checkin error" });
  }
}

module.exports = { confirm };
