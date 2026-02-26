const { getGuestByUuid } = require("../models/guestModel");
const { generateGuestQrDataUrl } = require("./qrService");
const { maskPhone } = require("../utils/phone");

function toGuestResponse(guest) {
  if (!guest) return null;
  return {
    id: guest.id,
    uuid: guest.uuid,
    full_name: guest.full_name,
    mark_phone: guest.mark_phone || maskPhone(guest.phone || ""),
    department_name: guest.department_name,
    headquarter: guest.headquarter,
    event_name: guest.event_name,
    seat: guest.seat,
    lucky_number: guest.lucky_number,
    is_checkin: !!guest.is_checkin,
    checkin_at: guest.checkin_at,
    event_id: guest.event_id,
    eligible_lucky: !!guest.eligible_lucky,
  };
}

async function getGuestProfile(code) {
  const guest = await getGuestByUuid(code);
  return toGuestResponse(guest);
}

async function getGuestQr(code, baseUrl) {
  const guest = await getGuestByUuid(code);
  if (!guest) return null;
  const qrCode = await generateGuestQrDataUrl(guest.uuid, baseUrl);
  return qrCode;
}

module.exports = {
  getGuestProfile,
  getGuestQr,
};
