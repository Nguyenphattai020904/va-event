document.addEventListener("DOMContentLoaded", () => {
  const config = window.APP_CONFIG || {};
  const apiBase = (config.apiBaseUrl || "").replace(/\/$/, "");
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");

  const nameEl = document.getElementById("guest-name");
  const deptEl = document.getElementById("guest-dept");
  const eventEl = document.getElementById("event-name");
  const seatLabel = document.getElementById("seat-label");
  const seatValue = document.getElementById("seat-value");
  const statusBox = document.getElementById("status-box");
  const statusText = document.getElementById("status-text");
  const luckyBox = document.getElementById("lucky-box");
  const luckyNumberEl = document.getElementById("lucky-number");
  const btnConfirm = document.getElementById("btn-confirm");
  const infoNote = document.getElementById("info-note");
  const errorMsg = document.getElementById("error-msg");

  let guestEligible = true;

  if (!code) {
    document.body.innerHTML =
      '<p style="color:white;text-align:center;margin-top:40px;">Thiếu mã check-in</p>';
    return;
  }

  btnConfirm.addEventListener("click", confirmCheckin);
  loadGuest();

  async function loadGuest() {
    try {
      const response = await fetch(`${apiBase}/api/guests/${code}`);
      const data = await response.json();
      if (!data.ok) throw new Error(data.message || "Guest not found");

      const guest = data.guest;
      nameEl.textContent = guest.full_name;
      deptEl.textContent = guest.department_name || "—";
      eventEl.textContent = guest.event_name || "—";
      guestEligible = !!guest.eligible_lucky;

      if (guest.seat) {
        seatLabel.style.display = "block";
        seatValue.style.display = "block";
        seatValue.textContent = guest.seat;
      }

      if (!guestEligible) {
        luckyBox.style.display = "none";
        infoNote.textContent =
          "Khách này không tham gia chương trình dự thưởng. Vẫn cần xác nhận điểm danh.";
      }

      if (guest.is_checkin) {
        setCheckedState();
        if (guest.lucky_number) {
          luckyBox.style.display = "block";
          luckyNumberEl.textContent = guest.lucky_number;
          infoNote.textContent = `Khách đã check-in lúc ${(
            guest.checkin_at || ""
          )
            .toString()
            .replace("T", " ")}`;
        } else {
          infoNote.textContent = "Khách đã được đánh dấu check-in.";
        }
      } else {
        setPendingState();
        infoNote.textContent = "Vui lòng xác nhận khi khách đã có mặt.";
      }
    } catch (err) {
      console.error(err);
      document.body.innerHTML =
        '<p style="color:white;text-align:center;margin-top:40px;">Không tìm thấy khách.</p>';
    }
  }

  function setCheckedState() {
    statusBox.classList.remove("pending");
    statusBox.classList.add("checked");
    statusText.textContent = "ĐÃ CHECK-IN";
    btnConfirm.disabled = true;
  }

  function setPendingState() {
    statusBox.classList.remove("checked");
    statusBox.classList.add("pending");
    statusText.textContent = "Chưa check-in";
    btnConfirm.disabled = false;
  }

  async function confirmCheckin() {
    btnConfirm.disabled = true;
    errorMsg.style.display = "none";
    errorMsg.textContent = "";

    try {
      const response = await fetch(`${apiBase}/api/checkin/confirm`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const data = await response.json();

      if (!data.ok) {
        throw new Error(data.message || "Check-in failed");
      }

      setCheckedState();
      if (data.eligible === false) {
        luckyBox.style.display = "none";
        infoNote.textContent =
          data.message ||
          "Đã ghi nhận điểm danh (không tham gia dự thưởng). Tin nhắn cảm ơn đã được gửi.";
      } else {
        luckyBox.style.display = "block";
        luckyNumberEl.textContent = data.lucky_number || "---";
        infoNote.textContent =
          "Đã check-in thành công. Số may mắn đã được gửi qua Zalo ZNS cho khách.";
      }
    } catch (err) {
      console.error(err);
      errorMsg.textContent = err.message;
      errorMsg.style.display = "block";
      btnConfirm.disabled = false;
    }
  }
});
