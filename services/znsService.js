const axios = require("axios");
const { normalizePhone } = require("../utils/phone");

async function sendTemplate({ phone, templateId, templateData, trackingId }) {
  const normalizedPhone = normalizePhone(phone);
  if (!normalizedPhone) {
    throw new Error("Invalid phone");
  }

  const url = "https://business.openapi.zalo.me/message/template";
  const accessToken = process.env.ZNS_ACCESS_TOKEN;
  if (!accessToken) {
    throw new Error("Missing ZNS access token");
  }
  const body = {
    phone: normalizedPhone,
    template_id: templateId,
    template_data: templateData,
    tracking_id: trackingId,
  };

  const response = await axios.post(url, body, {
    headers: { access_token: accessToken },
  });
  return response.data;
}

module.exports = { sendTemplate };
