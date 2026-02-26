document.addEventListener("DOMContentLoaded", () => {
  const config = window.APP_CONFIG || {};
  const apiBase = (config.apiBaseUrl || "").replace(/\/$/, "");

  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");

  if (!code) {
    document.body.innerHTML =
      '<p style="color:white;text-align:center;margin-top:40px;">Thiếu mã vé</p>';
    return;
  }

  const guestUrl = `${apiBase}/api/guests/${code}`;
  const qrUrl = `${apiBase}/api/guests/${code}/qr`;

  Promise.all([fetch(guestUrl).then((r) => r.json()), fetch(qrUrl).then((r) => r.json())])
    .then(([guestRes, qrRes]) => {
      if (!guestRes.ok) throw new Error(guestRes.message || "Guest not found");

      const guest = guestRes.guest;
      document.getElementById("guest-name").textContent = guest.full_name;
      document.getElementById("guest-dept").textContent =
        guest.department_name || "—";
      document.getElementById("event-name").textContent =
        guest.event_name || "—";

      if (guest.seat) {
        document.getElementById("seat-label").style.display = "block";
        const seatValue = document.getElementById("seat-value");
        seatValue.style.display = "block";
        seatValue.textContent = guest.seat;
      }

      document.getElementById("qr-img").src = qrRes.qr_code;
      document.getElementById("uuid-note").innerHTML = `Mã vé của bạn: <strong>${guest.uuid}</strong>`;
    })
    .catch((err) => {
      console.error(err);
      document.body.innerHTML =
        '<p style="color:white;text-align:center;margin-top:40px;">Không tìm thấy vé.</p>';
    });
});
