const pool = require("../config/db");
const { normalizePhone } = require("../utils/phone");

const guestSelectFields = `
  et.id,
  et.ticket_uuid AS uuid,
  et.event_id,
  et.customer_id,
  et.seat_code AS seat,
  la1.lucky_number AS lucky_number,
  la2.lucky_number AS lucky_number_2,
  CASE WHEN et.checkin_status = 'checked_in' THEN 1 ELSE 0 END AS is_checkin,
  et.checked_in_at AS checkin_at,
  et.eligible_lucky,
  c.full_name,
  c.phone_e164 AS phone,
  c.department_name,
  c.headquarter,
  NULL AS mark_phone,
  e.name AS event_name
`;

const guestJoinClause = `
  FROM event_tickets et
  INNER JOIN customers c ON c.id = et.customer_id
  INNER JOIN events e ON e.id = et.event_id
  LEFT JOIN lucky_rounds lr1 ON lr1.event_id = et.event_id AND lr1.round_no = 1
  LEFT JOIN lucky_assignments la1 ON la1.round_id = lr1.id AND la1.ticket_id = et.id
  LEFT JOIN lucky_rounds lr2 ON lr2.event_id = et.event_id AND lr2.round_no = 2
  LEFT JOIN lucky_assignments la2 ON la2.round_id = lr2.id AND la2.ticket_id = et.id
`;

async function getGuestByUuid(uuid) {
  const [rows] = await pool.query(
    `
    SELECT ${guestSelectFields} ${guestJoinClause}
    WHERE et.ticket_uuid = ?
  `,
    [uuid],
  );
  return rows[0] || null;
}

async function getGuestsByEventId(eventId) {
  const [rows] = await pool.query(
    `
    SELECT ${guestSelectFields} ${guestJoinClause}
    WHERE et.event_id = ?
    ORDER BY c.full_name
  `,
    [eventId],
  );
  return rows;
}

async function getGuestsForAdmin(eventId, filters = {}) {
  let sql = `
    SELECT ${guestSelectFields} ${guestJoinClause}
    WHERE et.event_id = ?
  `;
  const params = [eventId];

  if (filters.status === "checked") {
    sql += " AND et.checkin_status = 'checked_in'";
  } else if (filters.status === "pending") {
    sql += " AND et.checkin_status = 'pending'";
  }

  if (filters.q) {
    const like = `%${filters.q}%`;
    sql += " AND (c.full_name LIKE ? OR c.phone_e164 LIKE ?)";
    params.push(like, like);
  }

  sql += " ORDER BY c.full_name";

  const [rows] = await pool.query(sql, params);
  return rows;
}

async function getGuestByUuidForUpdate(conn, uuid) {
  const [rows] = await conn.query(
    `
    SELECT ${guestSelectFields} ${guestJoinClause}
    WHERE et.ticket_uuid = ?
    FOR UPDATE
  `,
    [uuid],
  );
  return rows[0] || null;
}

async function ensureLuckyRound(conn, eventId, roundNo, templateId = null) {
  await conn.query(
    `
    INSERT INTO lucky_rounds (event_id, round_no, min_number, max_number, template_id, is_active)
    VALUES (?, ?, 0, 700, ?, 1)
    ON DUPLICATE KEY UPDATE template_id = COALESCE(template_id, VALUES(template_id))
  `,
    [eventId, roundNo, templateId],
  );

  const [rows] = await conn.query(
    `
    SELECT id, min_number, max_number
    FROM lucky_rounds
    WHERE event_id = ? AND round_no = ?
    LIMIT 1
  `,
    [eventId, roundNo],
  );

  return rows[0] || null;
}

async function getRoundConfig(eventId, roundNo) {
  const [rows] = await pool.query(
    `
    SELECT id, min_number, max_number
    FROM lucky_rounds
    WHERE event_id = ? AND round_no = ?
    LIMIT 1
  `,
    [eventId, roundNo],
  );
  return rows[0] || null;
}

async function assignLuckyNumber(
  conn,
  { eventId, ticketId, roundNo, luckyNumber, assignedBy = "system" },
) {
  const round = await ensureLuckyRound(conn, eventId, roundNo);
  if (!round) {
    const err = new Error(`Lucky round ${roundNo} not found`);
    err.code = "ROUND_NOT_FOUND";
    throw err;
  }

  await conn.query(
    `
    INSERT INTO lucky_assignments (event_id, round_id, ticket_id, lucky_number, assigned_by)
    VALUES (?, ?, ?, ?, ?)
  `,
    [eventId, round.id, ticketId, luckyNumber, assignedBy],
  );

  return round;
}

async function updateGuestCheckin(conn, guestId, luckyNumber) {
  const [ticketRows] = await conn.query(
    "SELECT id, event_id FROM event_tickets WHERE id = ? LIMIT 1 FOR UPDATE",
    [guestId],
  );
  const ticket = ticketRows[0];
  if (!ticket) {
    const err = new Error("Ticket not found");
    err.code = "NOT_FOUND";
    throw err;
  }

  await assignLuckyNumber(conn, {
    eventId: ticket.event_id,
    ticketId: ticket.id,
    roundNo: 1,
    luckyNumber,
    assignedBy: "system",
  });

  await conn.query(
    `
    UPDATE event_tickets
    SET checkin_status = 'checked_in', checked_in_at = NOW()
    WHERE id = ?
  `,
    [guestId],
  );
}

async function markGuestChecked(conn, guestId) {
  await conn.query(
    `
    UPDATE event_tickets
    SET checkin_status = 'checked_in', checked_in_at = NOW()
    WHERE id = ?
  `,
    [guestId],
  );
}

async function getGuestsByIds(ids) {
  if (!ids || ids.length === 0) return [];
  const placeholders = ids.map(() => "?").join(",");
  const [rows] = await pool.query(
    `
    SELECT ${guestSelectFields} ${guestJoinClause}
    WHERE et.id IN (${placeholders})
  `,
    ids,
  );
  return rows;
}

async function upsertCustomer(
  { full_name, phone, department_name, headquarter },
  conn,
) {
  const executor = conn || pool;
  const normalizedPhone = normalizePhone(phone);
  if (!normalizedPhone) {
    throw new Error("Phone is required");
  }

  const [result] = await executor.query(
    `
    INSERT INTO customers (full_name, phone_e164, department_name, headquarter)
    VALUES (?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      full_name = VALUES(full_name),
      department_name = VALUES(department_name),
      headquarter = VALUES(headquarter)
  `,
    [full_name, normalizedPhone, department_name, headquarter],
  );

  if (result.insertId) {
    return result.insertId;
  }

  const [rows] = await executor.query(
    "SELECT id FROM customers WHERE phone_e164 = ?",
    [normalizedPhone],
  );
  return rows[0]?.id || null;
}

async function insertEventGuest(
  {
    eventId,
    customerId,
    uuid,
    seat,
    luckyNumber,
    isCheckin,
    checkinAt,
    eligibleLucky = true,
  },
  conn,
) {
  const executor = conn || pool;
  const [result] = await executor.query(
    `
    INSERT INTO event_tickets (
      event_id,
      customer_id,
      ticket_uuid,
      seat_code,
      eligible_lucky
    )
    VALUES (?, ?, ?, ?, ?)
  `,
    [
      eventId,
      customerId,
      uuid,
      seat || null,
      eligibleLucky ? 1 : 0,
    ],
  );
  const ticketId = result.insertId;

  if (luckyNumber) {
    await assignLuckyNumber(executor, {
      eventId,
      ticketId,
      roundNo: 1,
      luckyNumber,
      assignedBy: "manual",
    });
  }

  if (isCheckin) {
    await executor.query(
      `
      UPDATE event_tickets
      SET checkin_status = 'checked_in',
          checked_in_at = ?
      WHERE id = ?
    `,
      [checkinAt || new Date(), ticketId],
    );
  }

  return ticketId;
}

async function findGuestByUuid(uuid) {
  return getGuestByUuid(uuid);
}

async function updateGuestEligibility(guestId, eligible) {
  await pool.query(
    `
    UPDATE event_tickets
    SET eligible_lucky = ?
    WHERE id = ?
  `,
    [eligible ? 1 : 0, guestId],
  );
}

async function getGuestByEventAndPhoneForUpdate(conn, eventId, phoneE164) {
  const [rows] = await conn.query(
    `
    SELECT ${guestSelectFields} ${guestJoinClause}
    WHERE et.event_id = ? AND c.phone_e164 = ?
    LIMIT 1
    FOR UPDATE
  `,
    [eventId, phoneE164],
  );
  return rows[0] || null;
}

async function getLuckyNumberByTicketRound(conn, eventId, ticketId, roundNo) {
  const [rows] = await conn.query(
    `
    SELECT la.lucky_number
    FROM lucky_assignments la
    INNER JOIN lucky_rounds lr ON lr.id = la.round_id
    WHERE la.event_id = ? AND la.ticket_id = ? AND lr.round_no = ?
    LIMIT 1
  `,
    [eventId, ticketId, roundNo],
  );

  return rows[0]?.lucky_number || null;
}

module.exports = {
  getGuestByUuid,
  getGuestsByEventId,
  getGuestsForAdmin,
  getGuestByUuidForUpdate,
  updateGuestCheckin,
  markGuestChecked,
  getGuestsByIds,
  upsertCustomer,
  insertEventGuest,
  findGuestByUuid,
  updateGuestEligibility,
  assignLuckyNumber,
  ensureLuckyRound,
  getRoundConfig,
  getGuestByEventAndPhoneForUpdate,
  getLuckyNumberByTicketRound,
};
