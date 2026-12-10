-- Test booking creation script
-- Run this in MySQL to create a test booking

-- First, get the IDs we need
SELECT user_id, name, role FROM users WHERE role = 'seeker' LIMIT 1;
SELECT user_id, name, role FROM users WHERE role = 'provider' LIMIT 1;
SELECT id, name, created_by FROM careproviders LIMIT 1;

-- Create a test booking (replace the IDs with actual values from above queries)
-- Example: If seeker user_id = 1 and careprovider id = 1
INSERT INTO bookings (seeker_id, provider_id, start_date, end_date, total_amount, status, service_address, special_instructions)
VALUES (
  1,  -- Replace with actual seeker user_id
  1,  -- Replace with actual careprovider id
  DATE_ADD(NOW(), INTERVAL 1 DAY),  -- Tomorrow
  DATE_ADD(NOW(), INTERVAL 1 DAY) + INTERVAL 2 HOUR,  -- 2 hours later
  50.00,
  'pending',
  '123 Test Street, Boston, MA',
  'Test booking for verification'
);

-- Verify the booking was created
SELECT 
  b.id,
  b.status,
  b.start_date,
  su.name AS seeker_name,
  cp.name AS careprovider_name,
  pu.name AS provider_user_name
FROM bookings b
JOIN users su ON b.seeker_id = su.user_id
JOIN careproviders cp ON b.provider_id = cp.id
JOIN users pu ON cp.created_by = pu.user_id
ORDER BY b.id DESC
LIMIT 1;
