SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS events (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  starts_at DATETIME NOT NULL,
  ends_at DATETIME NULL,
  status ENUM('draft', 'published', 'closed') NOT NULL DEFAULT 'published',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_events_code (code),
  KEY idx_events_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  full_name VARCHAR(255) NOT NULL,
  phone_e164 VARCHAR(20) NOT NULL,
  department_name VARCHAR(255) NULL,
  headquarter VARCHAR(255) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_customers_phone_e164 (phone_e164),
  KEY idx_customers_full_name (full_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS event_tickets (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  event_id BIGINT UNSIGNED NOT NULL,
  customer_id BIGINT UNSIGNED NOT NULL,
  ticket_uuid CHAR(36) NOT NULL,
  seat_code VARCHAR(50) NULL,
  eligible_lucky TINYINT(1) NOT NULL DEFAULT 1,
  checkin_status ENUM('pending', 'checked_in') NOT NULL DEFAULT 'pending',
  checked_in_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_event_tickets_ticket_uuid (ticket_uuid),
  UNIQUE KEY uk_event_tickets_event_customer (event_id, customer_id),
  KEY idx_event_tickets_event_checkin (event_id, checkin_status),
  KEY idx_event_tickets_customer (customer_id),
  CONSTRAINT fk_event_tickets_event
    FOREIGN KEY (event_id) REFERENCES events(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_event_tickets_customer
    FOREIGN KEY (customer_id) REFERENCES customers(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lucky_rounds (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  event_id BIGINT UNSIGNED NOT NULL,
  round_no TINYINT UNSIGNED NOT NULL,
  min_number SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  max_number SMALLINT UNSIGNED NOT NULL DEFAULT 700,
  template_id VARCHAR(64) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_lucky_rounds_event_round (event_id, round_no),
  KEY idx_lucky_rounds_event_active (event_id, is_active),
  CONSTRAINT fk_lucky_rounds_event
    FOREIGN KEY (event_id) REFERENCES events(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_lucky_rounds_range CHECK (min_number <= max_number)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lucky_assignments (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  event_id BIGINT UNSIGNED NOT NULL,
  round_id BIGINT UNSIGNED NOT NULL,
  ticket_id BIGINT UNSIGNED NOT NULL,
  lucky_number CHAR(3) NOT NULL,
  assigned_by ENUM('system', 'manual') NOT NULL DEFAULT 'system',
  assigned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  zns_tracking_id VARCHAR(80) NULL,
  zns_sent_at DATETIME NULL,
  UNIQUE KEY uk_lucky_assignments_event_number (event_id, lucky_number),
  UNIQUE KEY uk_lucky_assignments_round_ticket (round_id, ticket_id),
  KEY idx_lucky_assignments_event (event_id),
  KEY idx_lucky_assignments_ticket (ticket_id),
  CONSTRAINT fk_lucky_assignments_event
    FOREIGN KEY (event_id) REFERENCES events(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_lucky_assignments_round
    FOREIGN KEY (round_id) REFERENCES lucky_rounds(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_lucky_assignments_ticket
    FOREIGN KEY (ticket_id) REFERENCES event_tickets(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT chk_lucky_assignments_number CHECK (lucky_number REGEXP '^[0-9]{3}$')
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS message_logs (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  channel ENUM('zns') NOT NULL,
  template_id VARCHAR(64) NOT NULL,
  tracking_id VARCHAR(80) NOT NULL,
  ticket_id BIGINT UNSIGNED NULL,
  phone_e164 VARCHAR(20) NOT NULL,
  payload_json JSON NOT NULL,
  provider_response_json JSON NULL,
  status ENUM('queued', 'sent', 'error') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  sent_at DATETIME NULL,
  UNIQUE KEY uk_message_logs_channel_tracking (channel, tracking_id),
  KEY idx_message_logs_ticket (ticket_id),
  KEY idx_message_logs_status_created (status, created_at),
  CONSTRAINT fk_message_logs_ticket
    FOREIGN KEY (ticket_id) REFERENCES event_tickets(id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
