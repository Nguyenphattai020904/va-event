-- Deprecated since VA Event v2.
-- The system now uses:
--   - event_tickets
--   - lucky_rounds
--   - lucky_assignments
-- Run sql/00_drop_recreate.sql + sql/01_schema.sql + sql/02_seed.sql instead.

SELECT 'Deprecated migration: use sql/01_schema.sql for VA Event v2 schema.' AS status;
