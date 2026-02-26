# VA Event v2

Hệ thống quản lý khách mời sự kiện với các chức năng:
- Phát hành vé QR theo khách.
- Check-in khách tại sự kiện.
- Cấp số may mắn theo round.
- Gửi ZNS (thư mời, thông báo số, cảm ơn).
- Quản trị danh sách khách qua trang admin.

## 1. Công nghệ sử dụng
- Node.js + Express.
- MySQL 8+.
- `mysql2` (pool + transaction).
- `qrcode` (tạo QR SVG/data URL).
- `axios` (gửi ZNS).
- `jest` + `supertest` (test API).

## 2. Cấu trúc thư mục và chức năng file

### Runtime chính
- [server.js](/c:/va-event/server.js): entrypoint chạy server.
- [app.js](/c:/va-event/app.js): cấu hình Express, static file, routes.
- [config/appConfig.js](/c:/va-event/config/appConfig.js): đọc config từ `.env`.
- [config/db.js](/c:/va-event/config/db.js): MySQL pool.

### API layer
- [routes/guestRoutes.js](/c:/va-event/routes/guestRoutes.js): API lấy thông tin vé/QR.
- [routes/checkinRoutes.js](/c:/va-event/routes/checkinRoutes.js): API check-in (có rate limit).
- [routes/adminRoutes.js](/c:/va-event/routes/adminRoutes.js): API admin (Bearer auth).
- [routes/webhookRoutes.js](/c:/va-event/routes/webhookRoutes.js): webhook follow Zalo (có rate limit).

- [controllers/guestController.js](/c:/va-event/controllers/guestController.js): xử lý request guest.
- [controllers/checkinController.js](/c:/va-event/controllers/checkinController.js): xác nhận check-in.
- [controllers/adminController.js](/c:/va-event/controllers/adminController.js): nghiệp vụ admin.
- [controllers/webhookController.js](/c:/va-event/controllers/webhookController.js): nhận webhook follow.

### Business/service layer
- [services/guestService.js](/c:/va-event/services/guestService.js): build response guest public.
- [services/checkinService.js](/c:/va-event/services/checkinService.js): check-in, cấp số round 1, gửi ZNS, log message.
- [services/adminService.js](/c:/va-event/services/adminService.js): gửi invite, gửi số round 1/2, tạo khách, cập nhật eligibility.
- [services/qrService.js](/c:/va-event/services/qrService.js): tạo QR data URL và QR file.
- [services/znsService.js](/c:/va-event/services/znsService.js): wrapper gọi API ZNS.

### Data access
- [models/guestModel.js](/c:/va-event/models/guestModel.js): truy vấn DB cho khách/ticket/round/assignment.

### Middleware
- [middleware/adminAuth.js](/c:/va-event/middleware/adminAuth.js): xác thực `Authorization: Bearer <ADMIN_SECRET>`.
- [middleware/rateLimit.js](/c:/va-event/middleware/rateLimit.js): rate limit in-memory.

### Frontend
- [public/admin.html](/c:/va-event/public/admin.html) + [public/js/admin.js](/c:/va-event/public/js/admin.js): trang quản trị.
- [public/checkin.html](/c:/va-event/public/checkin.html) + [public/js/checkin.js](/c:/va-event/public/js/checkin.js): trang check-in.
- [public/ticket.html](/c:/va-event/public/ticket.html) + [public/js/ticket.js](/c:/va-event/public/js/ticket.js): trang vé.
- [public/qr.html](/c:/va-event/public/qr.html) + [public/js/qr.js](/c:/va-event/public/js/qr.js): trang QR lớn.

### Database scripts
- [sql/00_drop_recreate.sql](/c:/va-event/sql/00_drop_recreate.sql): xóa/tạo lại DB `va_event`.
- [sql/01_schema.sql](/c:/va-event/sql/01_schema.sql): schema v2.
- [sql/02_seed.sql](/c:/va-event/sql/02_seed.sql): seed data mẫu.
- [setup_database.sql](/c:/va-event/setup_database.sql): entrypoint tương thích, source schema + seed.
- [setup.sh](/c:/va-event/setup.sh): shell script setup nhanh DB.

## 3. Thiết kế dữ liệu (schema v2)
- `events`: thông tin sự kiện.
- `customers`: khách (unique theo `phone_e164` toàn cục).
- `event_tickets`: vé của khách trong từng event (unique `(event_id, customer_id)`).
- `lucky_rounds`: cấu hình từng đợt phát số.
- `lucky_assignments`: số may mắn theo ticket/round.
  - Unique theo event: `(event_id, lucky_number)` để dùng chung 1 kho số trong event.
- `message_logs`: log gửi ZNS và phản hồi provider.

## 4. Setup source từ đầu

### 4.1. Điều kiện
- Node.js 18+.
- MySQL 8+.

### 4.2. Cài dependency
```bash
npm install
```

### 4.3. Tạo file môi trường
```bash
copy .env.example .env
```

Cấu hình tối thiểu trong `.env`:
- `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME=va_event`
- `ADMIN_SECRET`
- `ZALO_WEBHOOK_SECRET`
- `CHECKIN_BASE_URL`, `PUBLIC_BASE_URL`, `API_BASE_URL` (theo domain thực tế)

Nếu dùng ZNS thật:
- `ZNS_ACCESS_TOKEN`
- `ZNS_TEMPLATE_ID_INVITE`
- `ZNS_TEMPLATE_ID_CHECKIN`
- `ZNS_TEMPLATE_ID_THANKYOU`
- `ZNS_TEMPLATE_ID_LUCKY2` (nếu dùng đợt 2)

### 4.4. Setup database
```bash
mysql -u root -p < sql/00_drop_recreate.sql
mysql -u root -p va_event < sql/01_schema.sql
mysql -u root -p va_event < sql/02_seed.sql
```

### 4.5. Chạy app
```bash
npm start
```

Mặc định server chạy tại `http://localhost:3000`.

## 5. API chính

### Public
- `GET /api/guests/:code`: lấy thông tin khách theo `ticket_uuid`.
- `GET /api/guests/:code/qr`: lấy QR dạng data URL.
- `POST /api/checkin/confirm`: check-in với body `{ "code": "<ticket_uuid>" }`.

### Admin (cần header Bearer)
Header:
```http
Authorization: Bearer <ADMIN_SECRET>
```

- `GET /admin/guests?event_id=1[&status=pending|checked][&q=...]`
- `POST /admin/zns/send-invite` body: `{ "event_id": 1, "dry_run": true }`
- `POST /admin/zns/send-lucky` body: `{ "guest_ids": [1,2] }`
- `POST /admin/zns/send-lucky-2` body: `{ "guest_ids": [1] }`
- `POST /admin/zns/send-lucky-2-manual` body: `{ "event_id":1,"full_name":"...","phone":"...","lucky_number":"123","headquarter":"..." }`
- `POST /admin/guests` body: `{ "event_id":1,"full_name":"...","phone":"...","department_name":"...","headquarter":"...","seat":"A1","send_zns":true,"eligible_lucky":true }`
- `POST /admin/guests/:id/eligibility` body: `{ "eligible": true }`

### Webhook
- `POST /webhooks/zalo/follow`
  - body cần: `secret`, `event_id`, `full_name`, `phone`, ...
  - `secret` phải match `ZALO_WEBHOOK_SECRET`.

## 6. Luồng hoạt động end-to-end

### Luồng A: Gửi thư mời
1. Admin gọi `POST /admin/zns/send-invite`.
2. Hệ thống lấy danh sách ticket theo event.
3. Tạo QR file nếu chưa có (`public/uploads/<uuid>.svg`).
4. Gửi ZNS template invite.
5. Ghi log vào `message_logs`.

### Luồng B: Check-in và phát số đợt 1
1. Staff scan QR, mở `checkin.html?code=<ticket_uuid>`.
2. Frontend gọi `POST /api/checkin/confirm`.
3. Backend transaction:
   - Lock ticket.
   - Nếu đã check-in: trả trạng thái `ALREADY`.
   - Nếu không eligible: đánh dấu check-in + gửi thank-you (nếu cấu hình).
   - Nếu eligible: random số trong dải round 1, insert `lucky_assignments` (đảm bảo unique theo event), cập nhật trạng thái check-in.
4. Gửi ZNS check-in (số may mắn).
5. Ghi log vào `message_logs`.

### Luồng C: Gửi số đợt 2
1. Từ admin UI, bấm nút gửi đợt 2 trên từng row hoặc gửi theo danh sách.
2. Điều kiện:
   - Khách đã check-in.
   - Khách eligible.
   - Khách đã có số đợt 1.
3. Nếu chưa có số đợt 2, hệ thống tự cấp số round 2.
4. Gửi ZNS đợt 2.
5. Ghi log vào `message_logs`.

### Luồng D: Tạo khách tại chỗ
1. Admin tạo khách qua `POST /admin/guests`.
2. Upsert customer theo phone.
3. Tạo ticket mới cho event.
4. Nếu eligible, cấp số round 1 và đánh dấu checked-in.
5. Tạo QR và tùy chọn gửi ZNS ngay.

## 7. Bảo mật và vận hành
- Admin API dùng Bearer token, không dùng secret trong query/body.
- Check-in endpoint không dùng shared secret frontend.
- Rate limit đã bật:
  - `/api/checkin/confirm`
  - `/webhooks/zalo/follow`
- Public API không trả phone raw, chỉ trả `mark_phone`.

## 8. Test
Chạy test:
```bash
npm test
```

## 9. Ghi chú triển khai
- `public/uploads/` đang được ignore trong git.
- Nếu đổi domain production, cập nhật `CHECKIN_BASE_URL`, `PUBLIC_BASE_URL`, `API_BASE_URL`.
- Nếu đổi template ZNS, cập nhật các biến `ZNS_TEMPLATE_ID_*` trong `.env`.
