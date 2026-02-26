document.addEventListener("DOMContentLoaded", () => {
  const config = window.APP_CONFIG || {};
  const apiBase = (config.apiBaseUrl || "").replace(/\/$/, "");
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");

  if (!code) {
    document.body.innerHTML =
      '<p style="text-align:center;margin-top:40px;color:#9a0036;">Thiếu mã vé.</p>';
    return;
  }

  const nameEl = document.getElementById("guest-name");
  const deptEl = document.getElementById("guest-dept");
  const eventEl = document.getElementById("event-name");
  const codeEl = document.getElementById("guest-code");
  const qrImg = document.getElementById("qr-img");

  Promise.all([
    fetch(`${apiBase}/api/guests/${code}`).then((r) => r.json()),
    fetch(`${apiBase}/api/guests/${code}/qr`).then((r) => r.json()),
  ])
    .then(([guestRes, qrRes]) => {
      if (!guestRes.ok) {
        throw new Error("Guest not found");
      }
      nameEl.textContent = guestRes.guest.full_name;
      deptEl.textContent = guestRes.guest.department_name || "—";
      eventEl.textContent = guestRes.guest.event_name || "—";
      codeEl.textContent = guestRes.guest.uuid;
      qrImg.src = qrRes.qr_code;
    })
    .catch((err) => {
      console.error(err);
      document.body.innerHTML =
        '<p style="text-align:center;margin-top:40px;color:#9a0036;">Không tìm thấy vé.</p>';
    });
});
