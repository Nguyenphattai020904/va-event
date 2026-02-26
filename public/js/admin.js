document.addEventListener("DOMContentLoaded", () => {
  const config = window.APP_CONFIG || {};
  const apiBase = (config.apiBaseUrl || "").replace(/\/$/, "");

  const eventInput = document.getElementById("event-id");
  const secretInput = document.getElementById("secret");
  const loadBtn = document.getElementById("btn-load");
  const sendLuckyBtn = document.getElementById("btn-send-lucky");
  const exportBtn = document.getElementById("btn-export");
  const statusBar = document.getElementById("status-bar");
  const messageEl = document.getElementById("message");
  const tableBody = document.getElementById("guest-table");
  const statusSelect = document.getElementById("filter-status");
  const searchInput = document.getElementById("search-text");
  const manualEvent = document.getElementById("manual-event-id");
  const manualName = document.getElementById("manual-name");
  const manualPhone = document.getElementById("manual-phone");
  const manualHq = document.getElementById("manual-hq");
  const createBtn = document.getElementById("btn-create-guest");
  const createMsg = document.getElementById("create-message");

  // Lucky Round 2 Manual
  const lucky2Name = document.getElementById("lucky2-name");
  const lucky2Phone = document.getElementById("lucky2-phone");
  const lucky2Hq = document.getElementById("lucky2-hq");
  const sendLucky2ManualBtn = document.getElementById("btn-send-lucky2-manual");
  const lucky2Msg = document.getElementById("lucky2-message");

  let guests = [];
  const selected = new Set();

  manualEvent.value = eventInput.value;

  loadBtn.addEventListener("click", loadGuests);
  sendLuckyBtn.addEventListener("click", sendLucky);
  exportBtn.addEventListener("click", exportCsv);
  createBtn.addEventListener("click", createManualGuest);
  sendLucky2ManualBtn.addEventListener("click", sendLucky2Manual);
  tableBody.addEventListener("click", (e) => {
    const copyBtn = e.target.closest(".copy-btn");
    if (copyBtn) {
      const phone = copyBtn.getAttribute("data-phone");
      if (phone) {
        navigator.clipboard
          .writeText(phone)
          .then(() => setMessage("Đã copy số điện thoại.", "success"))
          .catch(() => setMessage("Không copy được số.", "error"));
      }
      return;
    }

    const round2Btn = e.target.closest(".send-round2-btn");
    if (round2Btn) {
      const id = Number(round2Btn.getAttribute("data-id"));
      if (id) {
        sendLuckyRound2ForGuest(id, round2Btn);
      }
    }
  });
  tableBody.addEventListener("change", (e) => {
    if (e.target.matches("input[type='checkbox'][data-id]")) {
      const id = Number(e.target.getAttribute("data-id"));
      if (e.target.checked) {
        selected.add(id);
      } else {
        selected.delete(id);
      }
      updateSelectionState();
      return;
    }
    if (e.target.matches("input[type='checkbox'][data-eligible]")) {
      const id = Number(e.target.getAttribute("data-eligible"));
      const value = e.target.checked;
      updateEligibility(id, value);
    }
  });
  searchInput.addEventListener("keyup", (e) => {
    if (e.key === "Enter") {
      loadGuests();
    }
  });
  eventInput.addEventListener("input", () => {
    if (!manualEvent.value || manualEvent.value === eventInput.defaultValue) {
      manualEvent.value = eventInput.value;
    }
  });

  function getAdminToken() {
    return secretInput.value.trim();
  }

  function getEventId() {
    return eventInput.value.trim();
  }

  function getManualEventId() {
    return (manualEvent.value || eventInput.value || "").trim();
  }

  function getAuthHeaders(includeJson = false) {
    const token = getAdminToken();
    if (!token) return null;
    const headers = { Authorization: `Bearer ${token}` };
    if (includeJson) {
      headers["Content-Type"] = "application/json";
    }
    return headers;
  }

  function setMessage(text, type = "") {
    messageEl.textContent = text || "";
    messageEl.className = `message ${type}`;
  }

  function renderGuests() {
    if (!guests.length) {
      tableBody.innerHTML =
        '<tr><td colspan="10" style="text-align:center;color:#94a3b8;">Không có dữ liệu.</td></tr>';
      updateSelectionState();
      return;
    }

    tableBody.innerHTML = guests
      .map((guest) => {
        const checked = selected.has(guest.id) ? "checked" : "";
        const disabled =
          !guest.is_checkin || !guest.lucky_number || !guest.eligible_lucky
            ? "disabled"
            : "";
        const badgeClass = guest.is_checkin ? "checked" : "pending";
        const badgeLabel = guest.is_checkin ? "ĐÃ ĐẾN" : "CHƯA";
        const canSendRound2 =
          !!guest.is_checkin && !!guest.eligible_lucky && !!guest.lucky_number;

        const maskedPhone = guest.mark_phone || formatMaskedPhone(guest.phone);
        return `
        <tr>
          <td>
            <input type="checkbox" data-id="${guest.id}" ${checked} ${disabled} />
          </td>
          <td>${guest.full_name || ""}</td>
          <td>
            <div class="phone-cell">
              <span>${maskedPhone || ""}</span>
              ${
                guest.phone
                  ? `<button type="button" class="copy-btn" data-phone="${guest.phone}">Copy</button>`
                  : ""
              }
            </div>
          </td>
          <td>${guest.department_name || ""}</td>
          <td>${guest.headquarter || ""}</td>
          <td><span class="badge ${badgeClass}">${badgeLabel}</span></td>
          <td>
            <input type="checkbox" data-eligible="${guest.id}" ${
              guest.eligible_lucky ? "checked" : ""
            } />
          </td>
          <td>${guest.lucky_number || "---"}</td>
          <td>
            <div class="round2-cell">
              <span>${guest.lucky_number_2 || "---"}</span>
              <button
                type="button"
                class="send-round2-btn"
                data-id="${guest.id}"
                ${canSendRound2 ? "" : "disabled"}
              >
                ${guest.lucky_number_2 ? "Gửi lại Đ2" : "Gửi Đ2"}
              </button>
            </div>
          </td>
          <td>${guest.checkin_at ? formatDate(guest.checkin_at) : ""}</td>
        </tr>`;
      })
      .join("");

    updateSelectionState();
  }

  function updateSelectionState() {
    sendLuckyBtn.disabled = selected.size === 0;
    statusBar.textContent = `Tổng: ${guests.length} | Đã chọn gửi: ${selected.size}`;
  }

  async function loadGuests() {
    const eventId = getManualEventId();
    const headers = getAuthHeaders(false);
    if (!eventId || !headers) {
      setMessage("Vui lòng nhập event_id và admin token.", "error");
      return;
    }

    setMessage("");
    statusBar.textContent = "Đang tải dữ liệu...";
    loadBtn.disabled = true;
    try {
      const params = new URLSearchParams({ event_id: eventId });
      if (statusSelect.value) {
        params.append("status", statusSelect.value);
      }
      const query = searchInput.value.trim();
      if (query) {
        params.append("q", query);
      }
      const res = await fetch(`${apiBase}/admin/guests?${params.toString()}`, {
        headers,
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.message || "Không tải được danh sách");
      }
      guests = data.guests || [];
      selected.clear();
      renderGuests();
      statusBar.textContent = `Tổng: ${guests.length} | Đã chọn gửi: 0`;
      setMessage("Đã tải danh sách khách.", "success");
    } catch (err) {
      console.error(err);
      setMessage(err.message, "error");
      statusBar.textContent = "Không tải được dữ liệu.";
    } finally {
      loadBtn.disabled = false;
    }
  }

  async function sendLucky() {
    const headers = getAuthHeaders(true);
    if (selected.size === 0 || !headers) {
      setMessage("Vui lòng nhập admin token.", "error");
      return;
    }
    sendLuckyBtn.disabled = true;
    setMessage("Đang gửi ZNS số dự thưởng...", "");
    try {
      const body = {
        guest_ids: Array.from(selected),
      };
      const res = await fetch(`${apiBase}/admin/zns/send-lucky`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.message || "Gửi thất bại");
      }
      const successCount = data.sent || 0;
      const failures = data.detail?.filter((d) => d.status !== "OK") || [];
      const failureMsg = failures.length
        ? ` | Lỗi: ${failures
            .slice(0, 3)
            .map((f) => `${f.id}:${f.status}`)
            .join(", ")}`
        : "";
      setMessage(
        `Đã gửi thành công ${successCount}/${data.total} khách.${failureMsg}`,
        failures.length ? "error" : "success",
      );
      selected.clear();
      updateSelectionState();
    } catch (err) {
      console.error(err);
      setMessage(err.message, "error");
    } finally {
      sendLuckyBtn.disabled = selected.size === 0;
    }
  }

  async function sendLuckyRound2ForGuest(id, triggerBtn) {
    const headers = getAuthHeaders(true);
    if (!headers) {
      setMessage("Vui lòng nhập admin token.", "error");
      return;
    }

    const guest = guests.find((g) => g.id === id);
    if (!guest) {
      setMessage("Không tìm thấy khách.", "error");
      return;
    }
    if (!guest.lucky_number) {
      setMessage("Khách chưa có số đợt 1, không thể gửi đợt 2.", "error");
      return;
    }

    if (triggerBtn) {
      triggerBtn.disabled = true;
    }

    try {
      const res = await fetch(`${apiBase}/admin/zns/send-lucky-2`, {
        method: "POST",
        headers,
        body: JSON.stringify({ guest_ids: [id] }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.message || "Gửi đợt 2 thất bại");
      }

      const rowResult = (data.detail || [])[0];
      if (!rowResult || rowResult.status !== "OK") {
        throw new Error(
          rowResult?.message ||
            `Không gửi được đợt 2 (${rowResult?.status || "UNKNOWN"})`,
        );
      }

      if (rowResult.lucky_number) {
        guest.lucky_number_2 = rowResult.lucky_number;
      }
      renderGuests();
      setMessage(
        `Đã gửi đợt 2 cho ${guest.full_name}. Số đợt 2: ${guest.lucky_number_2 || "---"}`,
        "success",
      );
    } catch (err) {
      console.error(err);
      setMessage(err.message, "error");
      renderGuests();
    } finally {
      if (triggerBtn) {
        triggerBtn.disabled = false;
      }
    }
  }

  function formatDate(value) {
    try {
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) return value;
      return date.toLocaleString("vi-VN");
    } catch {
      return value;
    }
  }

  function formatMaskedPhone(phone) {
    if (!phone) return "";
    const digits = phone.replace(/[^0-9]/g, "");
    if (digits.length <= 3) return digits;
    const visible = digits.slice(-3);
    return "X".repeat(digits.length - 3) + visible;
  }

  function exportCsv() {
    if (!guests.length) {
      setMessage("Không có dữ liệu để xuất.", "error");
      return;
    }
    const headers = [
      "Họ và tên",
      "Phone",
      "Đơn vị",
      "Trụ sở",
      "Trạng thái",
      "Tham gia thưởng",
      "Số lần 1",
      "Số lần 2",
      "Check-in lúc",
    ];
    const rows = guests.map((g) => {
      const rawPhone = g.phone || "";
      const masked = g.mark_phone || formatMaskedPhone(rawPhone);
      const phoneValue = rawPhone ? `${rawPhone}` : masked ? `${masked}` : "";
      return [
        g.full_name || "",
        phoneValue,
        g.department_name || "",
        g.headquarter || "",
        g.is_checkin ? "Đã đến" : "Chưa đến",
        g.eligible_lucky ? "Có" : "Không",
        g.lucky_number || "",
        g.lucky_number_2 || "",
        g.checkin_at ? formatDate(g.checkin_at) : "",
      ];
    });

    const csvBody = [headers, ...rows]
      .map((r) =>
        r
          .map((value) => {
            const v = (value || "").toString().replace(/"/g, '""');
            return `"${v}"`;
          })
          .join(","),
      )
      .join("\r\n");

    const BOM = "\uFEFF"; // ensure UTF-8 BOM for Excel compatibility
    const blob = new Blob([BOM + csvBody], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "guests.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function createManualGuest() {
    const eventId = getEventId();
    const headers = getAuthHeaders(true);
    const fullName = (manualName.value || "").trim();
    const phone = (manualPhone.value || "").trim();

    if (!eventId) {
      createMsg.textContent = "Vui lòng nhập event_id.";
      createMsg.className = "message error";
      return;
    }
    if (!fullName) {
      createMsg.textContent = "Họ tên là bắt buộc.";
      createMsg.className = "message error";
      return;
    }
    if (!phone) {
      createMsg.textContent = "Số điện thoại là bắt buộc.";
      createMsg.className = "message error";
      return;
    }
    if (!headers) {
      createMsg.textContent = "Vui lòng nhập admin token.";
      createMsg.className = "message error";
      return;
    }

    createBtn.disabled = true;
    createMsg.textContent = "Đang tạo khách...";
    createMsg.className = "message";

    const body = {
      event_id: Number(eventId),
      full_name: fullName,
      phone,
      headquarter: (manualHq.value || "").trim(),
      send_zns: true,
      eligible_lucky: true,
    };

    try {
      const res = await fetch(`${apiBase}/admin/guests`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.message || "Tạo khách thất bại");
      }
      if (data.guest.eligible_lucky !== false) {
        createMsg.textContent = `Đã tạo khách. Mã QR: ${data.guest.uuid}, Số may mắn: ${data.guest.lucky_number}`;
      } else {
        createMsg.textContent = `Đã tạo khách không tham gia rút thăm. Mã QR: ${data.guest.uuid}`;
      }
      createMsg.className = "message success";
      manualName.value = "";
      manualPhone.value = "";
      manualHq.value = "";
      await loadGuests();
    } catch (err) {
      console.error(err);
      createMsg.textContent = err.message;
      createMsg.className = "message error";
    } finally {
      createBtn.disabled = false;
    }
  }

  async function updateEligibility(id, value) {
    const headers = getAuthHeaders(true);
    if (!headers) {
      setMessage("Thiếu admin token để cập nhật.", "error");
      return;
    }
    try {
      const res = await fetch(`${apiBase}/admin/guests/${id}/eligibility`, {
        method: "POST",
        headers,
        body: JSON.stringify({ eligible: value }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.message || "Không cập nhật được trạng thái");
      }
      setMessage("Đã cập nhật trạng thái tham gia thưởng.", "success");
      const guest = guests.find((g) => g.id === id);
      if (guest) {
        guest.eligible_lucky = value;
      }
      if (!value) {
        selected.delete(id);
      }
      updateSelectionState();
      renderGuests();
    } catch (err) {
      console.error(err);
      setMessage(err.message, "error");
      renderGuests();
    }
  }

  async function sendLucky2Manual() {
    const headers = getAuthHeaders(true);
    const fullName = (lucky2Name.value || "").trim();
    const phone = (lucky2Phone.value || "").trim();
    const headquarter = (lucky2Hq.value || "").trim();
    const eventId = Number(getEventId());

    if (!fullName || !phone) {
      lucky2Msg.textContent = "Vui lòng nhập đầy đủ: Họ tên, Số điện thoại.";
      lucky2Msg.className = "message error";
      return;
    }

    if (!eventId) {
      lucky2Msg.textContent = "Vui lòng nhập Event ID trước khi gửi.";
      lucky2Msg.className = "message error";
      return;
    }
    if (!headers) {
      lucky2Msg.textContent = "Vui lòng nhập admin token trước khi gửi.";
      lucky2Msg.className = "message error";
      return;
    }

    // Auto random lucky number 000-700
    const luckyNumber = String(Math.floor(Math.random() * 701)).padStart(
      3,
      "0",
    );

    sendLucky2ManualBtn.disabled = true;
    lucky2Msg.textContent = `🎲 Random số: ${luckyNumber} - Đang gửi ZNS...`;
    lucky2Msg.className = "message";

    try {
      const res = await fetch(`${apiBase}/admin/zns/send-lucky-2-manual`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          event_id: eventId,
          full_name: fullName,
          phone: phone,
          headquarter: headquarter || "—",
          lucky_number: luckyNumber,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.message || "Gửi thất bại");
      }
      const dbInfo = data.db_updated ? " (đã lưu vào DB)" : "";
      lucky2Msg.textContent = `✅ Gửi thành công số ${luckyNumber} đến ${phone}${dbInfo}!`;
      lucky2Msg.className = "message success";

      // Clear form
      lucky2Name.value = "";
      lucky2Phone.value = "";
      lucky2Hq.value = "";
    } catch (err) {
      console.error(err);
      lucky2Msg.textContent = err.message;
      lucky2Msg.className = "message error";
    } finally {
      sendLucky2ManualBtn.disabled = false;
    }
  }
});
