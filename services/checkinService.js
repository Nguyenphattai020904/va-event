const pool = require("../config/db");
const {
  getGuestByUuidForUpdate,
  updateGuestCheckin,
  markGuestChecked,
  ensureLuckyRound,
  getRoundConfig,
} = require("../models/guestModel");
const { sendTemplate } = require("./znsService");
const { maskPhone } = require("../utils/phone");

const DEFAULT_MIN_LUCKY_NUMBER = 0;
const DEFAULT_MAX_LUCKY_NUMBER = 700;

async function logMessage({
  conn,
  templateId,
  trackingId,
  ticketId,
  phone,
  payload,
  providerResponse,
  status,
}) {
  try {
    await conn.query(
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

async function confirmCheckin(code) {
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const guest = await getGuestByUuidForUpdate(conn, code);
    if (!guest) {
      await conn.rollback();
      return { status: "NOT_FOUND" };
    }

    if (guest.is_checkin) {
      await conn.commit();
      return {
        status: "ALREADY",
        luckyNumber: guest.lucky_number,
        guest,
      };
    }

    if (!guest.eligible_lucky) {
      await markGuestChecked(conn, guest.id);
      await conn.commit();

      if (process.env.ZNS_TEMPLATE_ID_THANKYOU && guest.phone) {
        const trackingId = `THANKYOU_${guest.event_id}_${guest.id}`;
        const templatePayload = {
          customer_name: guest.full_name,
          department_name: guest.department_name || "—",
          ticket_code: guest.uuid,
          phone_number: guest.mark_phone || maskPhone(guest.phone || ""),
        };

        try {
          const response = await sendTemplate({
            phone: guest.phone,
            templateId: process.env.ZNS_TEMPLATE_ID_THANKYOU,
            templateData: templatePayload,
            trackingId,
          });

          await logMessage({
            conn,
            templateId: process.env.ZNS_TEMPLATE_ID_THANKYOU,
            trackingId,
            ticketId: guest.id,
            phone: guest.phone,
            payload: templatePayload,
            providerResponse: response,
            status: response?.error ? "error" : "sent",
          });
        } catch (err) {
          console.error(
            "Send thank-you ZNS error:",
            err.response?.data || err.message,
          );
          await logMessage({
            conn,
            templateId: process.env.ZNS_TEMPLATE_ID_THANKYOU,
            trackingId,
            ticketId: guest.id,
            phone: guest.phone,
            payload: templatePayload,
            providerResponse: err.response?.data || { message: err.message },
            status: "error",
          });
        }
      }

      return {
        status: "NO_PRIZE",
        guest,
      };
    }

    let luckyNumber = null;
    let roundConfig = await getRoundConfig(guest.event_id, 1);
    if (!roundConfig) {
      roundConfig = await ensureLuckyRound(conn, guest.event_id, 1);
    }

    const minNumber =
      typeof roundConfig?.min_number === "number"
        ? roundConfig.min_number
        : DEFAULT_MIN_LUCKY_NUMBER;
    const maxNumber =
      typeof roundConfig?.max_number === "number"
        ? roundConfig.max_number
        : DEFAULT_MAX_LUCKY_NUMBER;

    for (let i = 0; i < 20; i++) {
      const random =
        Math.floor(Math.random() * (maxNumber - minNumber + 1)) + minNumber;
      luckyNumber = String(random).padStart(3, "0");

      try {
        await updateGuestCheckin(conn, guest.id, luckyNumber);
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
      await conn.rollback();
      return { status: "NO_LUCKY" };
    }

    await conn.commit();

    const trackingId = `CHECKIN_${guest.event_id}_${guest.id}`;
    const templatePayload = {
      headquarter: guest.headquarter || guest.department_name || "—",
      department_name: guest.department_name || "—",
      phone_number: guest.mark_phone || maskPhone(guest.phone || ""),
      customer_name: guest.full_name,
      lucky_number: luckyNumber,
      ticket_code: guest.uuid,
    };

    try {
      const response = await sendTemplate({
        phone: guest.phone,
        templateId: process.env.ZNS_TEMPLATE_ID_CHECKIN,
        templateData: templatePayload,
        trackingId,
      });
      await logMessage({
        conn,
        templateId: process.env.ZNS_TEMPLATE_ID_CHECKIN,
        trackingId,
        ticketId: guest.id,
        phone: guest.phone,
        payload: templatePayload,
        providerResponse: response,
        status: response?.error ? "error" : "sent",
      });
    } catch (err) {
      console.error("Send ZNS error:", err.response?.data || err.message);
      await logMessage({
        conn,
        templateId: process.env.ZNS_TEMPLATE_ID_CHECKIN,
        trackingId,
        ticketId: guest.id,
        phone: guest.phone,
        payload: templatePayload,
        providerResponse: err.response?.data || { message: err.message },
        status: "error",
      });
    }

    return {
      status: "OK",
      luckyNumber,
      guest,
    };
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { confirmCheckin };
