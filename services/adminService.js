const crypto = require("crypto");
const pool = require("../config/db");
const {
  getGuestsByEventId,
  getGuestsForAdmin,
  getGuestsByIds,
  upsertCustomer,
  insertEventGuest,
  updateGuestEligibility,
  assignLuckyNumber,
  ensureLuckyRound,
  getRoundConfig,
  getGuestByEventAndPhoneForUpdate,
  getLuckyNumberByTicketRound,
} = require("../models/guestModel");
const { sendTemplate } = require("./znsService");
const { ensureGuestQrFile } = require("./qrService");
const { CHECKIN_BASE_URL } = require("../config/appConfig");
const { maskPhone, normalizePhone } = require("../utils/phone");

const DEFAULT_MIN_LUCKY_NUMBER = 0;
const DEFAULT_MAX_LUCKY_NUMBER = 700;

async function logMessage({
  templateId,
  trackingId,
  ticketId,
  phone,
  payload,
  providerResponse,
  status,
}) {
  try {
    await pool.query(
      `
      INSERT INTO message_logs (
        channel,
        template_id,
        tracking_id,
        ticket_id,
        phone_e164,
        payload_json,
        provider_response_json,
        status,
        sent_at
      )
      VALUES ('zns', ?, ?, ?, ?, ?, ?, ?, ?)
    `,
      [
        templateId || "",
        trackingId || "",
        ticketId || null,
        phone || "",
        JSON.stringify(payload || {}),
        providerResponse ? JSON.stringify(providerResponse) : null,
        status,
        status === "sent" ? new Date() : null,
      ],
    );
  } catch (err) {
    console.error("Log message error:", err.message);
  }
}

async function getLuckyRangeForRound(conn, eventId, roundNo, templateId = null) {
  let round = await getRoundConfig(eventId, roundNo);
  if (!round) {
    round = await ensureLuckyRound(conn, eventId, roundNo, templateId);
  }

  const minNumber =
    typeof round?.min_number === "number"
      ? round.min_number
      : DEFAULT_MIN_LUCKY_NUMBER;
  const maxNumber =
    typeof round?.max_number === "number"
      ? round.max_number
      : DEFAULT_MAX_LUCKY_NUMBER;

  return { minNumber, maxNumber };
}

async function sendInviteForEvent({ eventId, dryRun }) {
  const guests = await getGuestsByEventId(eventId);
  const templateId = process.env.ZNS_TEMPLATE_ID_INVITE;
  const detail = [];

  for (const guest of guests) {
    const trackingId = `INVITE_${guest.event_id}_${guest.id}`;
    await ensureGuestQrFile(guest.uuid, CHECKIN_BASE_URL);

    const templateData = {
      full_name: guest.full_name,
      headquarter: guest.headquarter || guest.department_name || "—",
      ticket_code: guest.uuid,
    };

    if (dryRun) {
      detail.push({
        id: guest.id,
        phone: guest.phone,
        tracking_id: trackingId,
        template_data: templateData,
        status: "DRY_RUN",
      });
      continue;
    }

    try {
      const response = await sendTemplate({
        phone: guest.phone,
        templateId,
        templateData,
        trackingId,
      });

      await logMessage({
        templateId,
        trackingId,
        ticketId: guest.id,
        phone: guest.phone,
        payload: templateData,
        providerResponse: response,
        status: response?.error ? "error" : "sent",
      });

      detail.push({
        id: guest.id,
        phone: guest.phone,
        tracking_id: trackingId,
        zalo_return: response,
        status: response.error ? "ERROR" : "OK",
      });
    } catch (err) {
      const providerError = err.response?.data || { message: err.message };
      await logMessage({
        templateId,
        trackingId,
        ticketId: guest.id,
        phone: guest.phone,
        payload: templateData,
        providerResponse: providerError,
        status: "error",
      });

      detail.push({
        id: guest.id,
        phone: guest.phone,
        tracking_id: trackingId,
        error: providerError,
        status: "ERROR",
      });
    }
  }

  const sent = detail.filter((item) => item.status === "OK").length;

  return {
    ok: true,
    total: guests.length,
    sent,
    dry_run: !!dryRun,
    detail,
  };
}

function toAdminGuest(row) {
  const maskedPhone = row.mark_phone || maskPhone(row.phone);
  return {
    id: row.id,
    uuid: row.uuid,
    full_name: row.full_name,
    phone: row.phone,
    mark_phone: maskedPhone,
    department_name: row.department_name,
    headquarter: row.headquarter,
    event_name: row.event_name,
    seat: row.seat,
    is_checkin: !!row.is_checkin,
    lucky_number: row.lucky_number,
    lucky_number_2: row.lucky_number_2,
    checkin_at: row.checkin_at,
    eligible_lucky: !!row.eligible_lucky,
  };
}

async function listGuestsForEvent(eventId, filters = {}) {
  const rows = await getGuestsForAdmin(eventId, filters);
  return rows.map(toAdminGuest);
}

function buildLuckyTemplateData(guest, luckyNumber) {
  return {
    headquarter: guest.headquarter || guest.department_name || "—",
    department_name: guest.department_name || "—",
    phone_number: guest.mark_phone || maskPhone(guest.phone || ""),
    customer_name: guest.full_name,
    lucky_number: luckyNumber,
    ticket_code: guest.uuid,
  };
}

function buildLuckyRound2TemplateData(guest, luckyNumber) {
  return {
    full_name: guest.full_name,
    headquarter: guest.headquarter || guest.department_name || "—",
    phone_number: guest.phone || guest.mark_phone || maskPhone(guest.phone || ""),
    lucky_number: luckyNumber,
  };
}

async function sendLuckyForGuests({ guestIds }) {
  return sendLuckyForGuestsWithTemplate({
    guestIds,
    templateId: process.env.ZNS_TEMPLATE_ID_CHECKIN,
    trackingPrefix: "LUCKY",
    buildTemplateData: buildLuckyTemplateData,
    luckyField: "lucky_number",
  });
}

async function sendLuckyForGuestsRound2({ guestIds }) {
  return sendLuckyForGuestsWithTemplate({
    guestIds,
    templateId: process.env.ZNS_TEMPLATE_ID_LUCKY2,
    trackingPrefix: "LUCKY2",
    buildTemplateData: buildLuckyRound2TemplateData,
    luckyField: "lucky_number_2",
    autoAssignRoundNo: 2,
  });
}

async function assignLuckyNumberForRound({
  eventId,
  ticketId,
  roundNo,
  assignedBy = "manual",
}) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const current = await getLuckyNumberByTicketRound(conn, eventId, ticketId, roundNo);
    if (current) {
      await conn.commit();
      return current;
    }

    const { minNumber, maxNumber } = await getLuckyRangeForRound(
      conn,
      eventId,
      roundNo,
      roundNo === 2 ? process.env.ZNS_TEMPLATE_ID_LUCKY2 || null : null,
    );

    let luckyNumber = null;
    for (let i = 0; i < 40; i++) {
      try {
        luckyNumber = randomLuckyNumber(minNumber, maxNumber);
        await assignLuckyNumber(conn, {
          eventId,
          ticketId,
          roundNo,
          luckyNumber,
          assignedBy,
        });
        await conn.commit();
        return luckyNumber;
      } catch (err) {
        if (err.code === "ER_DUP_ENTRY") {
          luckyNumber = null;
          continue;
        }
        throw err;
      }
    }

    const existed = await getLuckyNumberByTicketRound(conn, eventId, ticketId, roundNo);
    if (existed) {
      await conn.commit();
      return existed;
    }

    throw new Error("Không thể cấp số may mắn đợt 2");
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function sendLuckyForGuestsWithTemplate({
  guestIds,
  templateId,
  trackingPrefix,
  buildTemplateData,
  luckyField,
  autoAssignRoundNo = null,
}) {
  if (!guestIds || guestIds.length === 0) {
    return { ok: true, total: 0, sent: 0, detail: [] };
  }

  const rows = await getGuestsByIds(guestIds);
  const guestMap = new Map(rows.map((row) => [row.id, row]));
  const detail = [];
  let sent = 0;

  for (const id of guestIds) {
    const guest = guestMap.get(id);
    if (!guest) {
      detail.push({
        id,
        status: "NOT_FOUND",
        message: "Guest not found",
      });
      continue;
    }

    if (!guest.is_checkin) {
      detail.push({
        id,
        status: "NOT_CHECKED_IN",
        message: "Khách chưa check-in",
      });
      continue;
    }

    if (!guest.eligible_lucky) {
      detail.push({
        id,
        status: "NOT_ELIGIBLE",
        message: "Khách không tham gia dự thưởng",
      });
      continue;
    }

    let luckyNumber = guest[luckyField];

    if (autoAssignRoundNo === 2 && !luckyNumber) {
      if (!guest.lucky_number) {
        detail.push({
          id,
          status: "NO_ROUND1_NUMBER",
          message: "Khách chưa có số dự thưởng đợt 1",
        });
        continue;
      }

      try {
        luckyNumber = await assignLuckyNumberForRound({
          eventId: guest.event_id,
          ticketId: guest.id,
          roundNo: 2,
          assignedBy: "manual",
        });
      } catch (err) {
        detail.push({
          id,
          status: "NO_LUCKY_NUMBER",
          message: err.message || "Không thể cấp số may mắn đợt 2",
        });
        continue;
      }
    }

    if (!luckyNumber) {
      detail.push({
        id,
        status: "NO_LUCKY_NUMBER",
        message: "Chưa có số may mắn cho đợt này",
      });
      continue;
    }

    const trackingId = `${trackingPrefix}_${guest.event_id}_${guest.id}`;
    const templateData = buildTemplateData(guest, luckyNumber);

    try {
      const response = await sendTemplate({
        phone: guest.phone,
        templateId,
        templateData,
        trackingId,
      });

      await logMessage({
        templateId,
        trackingId,
        ticketId: guest.id,
        phone: guest.phone,
        payload: templateData,
        providerResponse: response,
        status: response?.error ? "error" : "sent",
      });

      detail.push({
        id: guest.id,
        phone: guest.phone,
        lucky_number: luckyNumber,
        zalo_return: response,
        status: response.error ? "ERROR" : "OK",
      });

      if (!response.error) {
        sent += 1;
      }
    } catch (err) {
      const providerError = err.response?.data || { message: err.message };
      await logMessage({
        templateId,
        trackingId,
        ticketId: guest.id,
        phone: guest.phone,
        payload: templateData,
        providerResponse: providerError,
        status: "error",
      });

      detail.push({
        id: guest.id,
        phone: guest.phone,
        status: "ERROR",
        message: providerError,
      });
    }
  }

  return {
    ok: true,
    total: guestIds.length,
    sent,
    detail,
  };
}

async function sendLucky2Manual({
  full_name,
  phone,
  headquarter,
  lucky_number,
  event_id,
}) {
  if (!phone || !full_name || !lucky_number || !event_id) {
    throw new Error("Missing required fields");
  }

  const conn = await pool.getConnection();
  let guest = null;
  let formattedLucky = null;

  try {
    await conn.beginTransaction();

    const normalizedPhone = normalizePhone(phone);
    if (!normalizedPhone) {
      throw new Error("Invalid phone");
    }

    guest = await getGuestByEventAndPhoneForUpdate(conn, event_id, normalizedPhone);
    if (!guest) {
      throw new Error("Không tìm thấy khách theo event_id và số điện thoại");
    }

    if (!guest.is_checkin) {
      throw new Error("Khách chưa check-in");
    }

    if (!guest.eligible_lucky) {
      throw new Error("Khách không tham gia dự thưởng");
    }

    if (!guest.lucky_number) {
      throw new Error("Khách chưa có số dự thưởng đợt 1");
    }

    const { minNumber, maxNumber } = await getLuckyRangeForRound(
      conn,
      event_id,
      2,
      process.env.ZNS_TEMPLATE_ID_LUCKY2 || null,
    );

    const num = parseInt(lucky_number, 10);
    if (Number.isNaN(num) || num < minNumber || num > maxNumber) {
      throw new Error(`Số may mắn phải trong dãy ${minNumber}-${maxNumber}`);
    }

    formattedLucky = String(num).padStart(3, "0");
    await assignLuckyNumber(conn, {
      eventId: event_id,
      ticketId: guest.id,
      roundNo: 2,
      luckyNumber: formattedLucky,
      assignedBy: "manual",
    });

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") {
      throw new Error(`Số ${formattedLucky || lucky_number} đã tồn tại trong sự kiện`);
    }
    throw err;
  } finally {
    conn.release();
  }

  const templateId = process.env.ZNS_TEMPLATE_ID_LUCKY2;
  const trackingId = `LUCKY2_MANUAL_${event_id}_${guest.id}_${Date.now()}`;
  const templateData = {
    full_name,
    headquarter: headquarter || guest.headquarter || guest.department_name || "—",
    phone_number: guest.phone,
    lucky_number: formattedLucky,
  };

  try {
    const response = await sendTemplate({
      phone: guest.phone,
      templateId,
      templateData,
      trackingId,
    });

    await logMessage({
      templateId,
      trackingId,
      ticketId: guest.id,
      phone: guest.phone,
      payload: templateData,
      providerResponse: response,
      status: response?.error ? "error" : "sent",
    });

    return {
      ok: true,
      status: response.error ? "ERROR" : "OK",
      db_updated: true,
      zalo_return: response,
    };
  } catch (err) {
    const providerError = err.response?.data || { message: err.message };
    await logMessage({
      templateId,
      trackingId,
      ticketId: guest.id,
      phone: guest.phone,
      payload: templateData,
      providerResponse: providerError,
      status: "error",
    });
    throw err;
  }
}

function randomLuckyNumber(minNumber, maxNumber) {
  const n = Math.floor(Math.random() * (maxNumber - minNumber + 1)) + minNumber;
  return String(n).padStart(3, "0");
}

async function createManualGuest({
  eventId,
  full_name,
  phone,
  department_name,
  headquarter,
  seat,
  send_zns,
  eligible_lucky = true,
}) {
  if (!phone) {
    throw new Error("Phone is required");
  }

  const conn = await pool.getConnection();
  let uuid = crypto.randomUUID();
  let luckyNumber = null;
  const eligibleLucky = eligible_lucky !== false;
  let ticketId = null;

  try {
    await conn.beginTransaction();
    const customerId = await upsertCustomer(
      { full_name, phone, department_name, headquarter },
      conn,
    );

    ticketId = await insertEventGuest(
      {
        eventId,
        customerId,
        uuid,
        seat,
        luckyNumber: null,
        isCheckin: true,
        checkinAt: new Date(),
        eligibleLucky,
      },
      conn,
    );

    if (eligibleLucky) {
      const { minNumber, maxNumber } = await getLuckyRangeForRound(
        conn,
        eventId,
        1,
        process.env.ZNS_TEMPLATE_ID_CHECKIN || null,
      );

      for (let i = 0; i < 30; i++) {
        try {
          luckyNumber = randomLuckyNumber(minNumber, maxNumber);
          await assignLuckyNumber(conn, {
            eventId,
            ticketId,
            roundNo: 1,
            luckyNumber,
            assignedBy: "manual",
          });
          break;
        } catch (err) {
          if (err.code === "ER_DUP_ENTRY") {
            luckyNumber = null;
            continue;
          }
          throw err;
        }
      }

      if (!luckyNumber) {
        throw new Error(
          `Không thể sinh số may mắn (hết ${String(minNumber).padStart(3, "0")}-${String(maxNumber).padStart(3, "0")}?)`,
        );
      }
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") {
      throw new Error("Khách đã tồn tại trong sự kiện này");
    }
    throw err;
  } finally {
    conn.release();
  }

  await ensureGuestQrFile(uuid, CHECKIN_BASE_URL);

  if (send_zns && phone) {
    try {
      const trackingId = `MANUAL_${eventId}_${uuid}`;
      if (eligibleLucky) {
        const templateData = {
          headquarter: headquarter || department_name || "—",
          department_name: department_name || "—",
          phone_number: maskPhone(phone || ""),
          customer_name: full_name,
          lucky_number: luckyNumber,
          ticket_code: uuid,
        };

        const response = await sendTemplate({
          phone,
          templateId: process.env.ZNS_TEMPLATE_ID_CHECKIN,
          templateData,
          trackingId,
        });

        await logMessage({
          templateId: process.env.ZNS_TEMPLATE_ID_CHECKIN,
          trackingId,
          ticketId,
          phone: normalizePhone(phone),
          payload: templateData,
          providerResponse: response,
          status: response?.error ? "error" : "sent",
        });
      } else if (process.env.ZNS_TEMPLATE_ID_THANKYOU) {
        const thankyouTrackingId = `MANUAL_THANKYOU_${eventId}_${uuid}`;
        const templateData = {
          customer_name: full_name,
          department_name: department_name || "—",
          ticket_code: uuid,
        };

        const response = await sendTemplate({
          phone,
          templateId: process.env.ZNS_TEMPLATE_ID_THANKYOU,
          templateData,
          trackingId: thankyouTrackingId,
        });

        await logMessage({
          templateId: process.env.ZNS_TEMPLATE_ID_THANKYOU,
          trackingId: thankyouTrackingId,
          ticketId,
          phone: normalizePhone(phone),
          payload: templateData,
          providerResponse: response,
          status: response?.error ? "error" : "sent",
        });
      }
    } catch (err) {
      console.error("Manual guest ZNS error:", err.response?.data || err.message);
    }
  }

  return {
    uuid,
    lucky_number: luckyNumber,
    eligible_lucky: eligibleLucky,
    mark_phone: maskPhone(phone),
  };
}

async function registerFollowerGuest({
  eventId,
  full_name,
  phone,
  department_name,
  headquarter,
}) {
  if (!phone) {
    throw new Error("Missing phone");
  }

  const conn = await pool.getConnection();
  const uuid = crypto.randomUUID();

  try {
    await conn.beginTransaction();
    const customerId = await upsertCustomer(
      { full_name, phone, department_name, headquarter },
      conn,
    );

    await insertEventGuest(
      {
        eventId,
        customerId,
        uuid,
        seat: null,
        luckyNumber: null,
        isCheckin: false,
        checkinAt: null,
        eligibleLucky: true,
      },
      conn,
    );

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    if (err.code === "ER_DUP_ENTRY") {
      return { duplicate: true };
    }
    throw err;
  } finally {
    conn.release();
  }

  await ensureGuestQrFile(uuid, CHECKIN_BASE_URL);

  if (phone) {
    try {
      const trackingId = `FOLLOW_INVITE_${eventId}_${uuid}`;
      const templateData = {
        full_name,
        headquarter: headquarter || department_name || "—",
        ticket_code: uuid,
      };

      const response = await sendTemplate({
        phone,
        templateId: process.env.ZNS_TEMPLATE_ID_INVITE,
        templateData,
        trackingId,
      });

      await logMessage({
        templateId: process.env.ZNS_TEMPLATE_ID_INVITE,
        trackingId,
        ticketId: null,
        phone: normalizePhone(phone),
        payload: templateData,
        providerResponse: response,
        status: response?.error ? "error" : "sent",
      });
    } catch (err) {
      console.error("Zalo follow invite error:", err.response?.data || err.message);
    }
  }

  return { uuid };
}

async function setGuestEligibility({ guestId, eligible }) {
  await updateGuestEligibility(guestId, eligible);
  return { ok: true };
}

module.exports = {
  sendInviteForEvent,
  listGuestsForEvent,
  sendLuckyForGuests,
  sendLuckyForGuestsRound2,
  sendLucky2Manual,
  createManualGuest,
  registerFollowerGuest,
  setGuestEligibility,
};
