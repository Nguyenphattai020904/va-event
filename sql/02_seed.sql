SET NAMES utf8mb4;

INSERT INTO events (id, code, name, description, starts_at, ends_at, status)
VALUES
  (
    1,
    'TECH-2026-TRI-AN',
    'Hội thảo Công Nghệ 2026',
    'Sự kiện tri ân khách hàng',
    '2026-02-15 08:30:00',
    '2026-02-15 12:00:00',
    'published'
  )
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  description = VALUES(description),
  starts_at = VALUES(starts_at),
  ends_at = VALUES(ends_at),
  status = VALUES(status);

INSERT INTO lucky_rounds (event_id, round_no, min_number, max_number, template_id, is_active)
VALUES
  (1, 1, 0, 700, NULL, 1),
  (1, 2, 0, 700, NULL, 1)
ON DUPLICATE KEY UPDATE
  min_number = VALUES(min_number),
  max_number = VALUES(max_number),
  template_id = VALUES(template_id),
  is_active = VALUES(is_active);

INSERT INTO customers (id, full_name, phone_e164, department_name, headquarter)
VALUES
  (1, 'Nguyễn Phát Tài', '84916303763', 'Phòng IT', 'Hồ Chí Minh'),
  (2, 'Đinh Thị Thua Hoa', '84981044100', 'Phòng Nhân Sự', 'Hồ Chí Minh'),
  (3, 'Nguyễn Lê Thanh Kiều', '84829258793', 'Phòng Kinh Doanh', 'Đà Nẵng')
ON DUPLICATE KEY UPDATE
  full_name = VALUES(full_name),
  department_name = VALUES(department_name),
  headquarter = VALUES(headquarter);

INSERT INTO event_tickets (
  id,
  event_id,
  customer_id,
  ticket_uuid,
  seat_code,
  eligible_lucky,
  checkin_status,
  checked_in_at
)
VALUES
  (1, 1, 1, '550e8400-e29b-41d4-a716-446655440000', 'A1', 1, 'pending', NULL),
  (2, 1, 2, '6ba7b810-9dad-11d1-80b4-00c04fd430c8', 'A2', 1, 'pending', NULL),
  (3, 1, 3, '6ba7b814-9dad-11d1-80b4-00c04fd430c9', 'B1', 1, 'checked_in', NOW())
ON DUPLICATE KEY UPDATE
  seat_code = VALUES(seat_code),
  eligible_lucky = VALUES(eligible_lucky),
  checkin_status = VALUES(checkin_status),
  checked_in_at = VALUES(checked_in_at);

INSERT INTO lucky_assignments (event_id, round_id, ticket_id, lucky_number, assigned_by)
SELECT lr.event_id, lr.id, 3, '123', 'system'
FROM lucky_rounds lr
WHERE lr.event_id = 1 AND lr.round_no = 1
ON DUPLICATE KEY UPDATE lucky_number = VALUES(lucky_number);
