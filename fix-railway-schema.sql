-- Fix Railway database schema to match local schema
-- Run this on your Railway MySQL database

-- 1. Drop the incorrect foreign key constraint
ALTER TABLE bookings DROP FOREIGN KEY bookings_ibfk_2;

-- 2. Add the correct foreign key constraint
-- provider_id should reference careproviders.id, not users.user_id
ALTER TABLE bookings 
ADD CONSTRAINT fk_bookings_provider 
FOREIGN KEY (provider_id) REFERENCES careproviders(id) 
ON DELETE CASCADE;

-- 3. Verify the change
SHOW CREATE TABLE bookings;

-- 4. Check existing foreign keys
SELECT 
  CONSTRAINT_NAME,
  TABLE_NAME,
  COLUMN_NAME,
  REFERENCED_TABLE_NAME,
  REFERENCED_COLUMN_NAME
FROM information_schema.KEY_COLUMN_USAGE
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'bookings'
  AND REFERENCED_TABLE_NAME IS NOT NULL;
