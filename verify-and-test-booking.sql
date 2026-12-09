-- Verify database structure and create test booking

-- 1. Check if tables exist
SHOW TABLES;

-- 2. Check bookings table structure
DESCRIBE bookings;

-- 3. Check users (get seeker and provider IDs)
SELECT user_id, name, email, role FROM users ORDER BY role, user_id;

-- 4. Check careproviders (get careprovider IDs)
SELECT id, name, created_by, is_verified FROM careproviders;

-- 5. Check existing bookings
SELECT * FROM bookings;

-- 6. Create a test booking
-- IMPORTANT: Replace the IDs below with actual IDs from steps 3 and 4
-- Example: If you have seeker user_id=1 and careprovider id=1

INSERT INTO bookings (
  seeker_id, 
  provider_id, 
  start_date, 
  end_date, 
  status, 
  total_amount,
  service_address,
  special_instructions
) VALUES (
  1,  -- Replace with actual seeker user_id from step 3
  1,  -- Replace with actual careprovider id from step 4
  DATE_ADD(NOW(), INTERVAL 1 DAY),
  DATE_ADD(NOW(), INTERVAL 1 DAY) + INTERVAL 2 HOUR,
  'pending',
  50.00,
  '123 Test Street, Boston, MA 02115',
  'Test booking created manually'
);

-- 7. Verify the booking was created
SELECT 
  b.id,
  b.status,
  b.start_date,
  b.end_date,
  b.total_amount,
  su.name AS seeker_name,
  su.email AS seeker_email,
  cp.name AS careprovider_name,
  pu.name AS provider_user_name,
  pu.email AS provider_email
FROM bookings b
JOIN users su ON b.seeker_id = su.user_id
JOIN careproviders cp ON b.provider_id = cp.id
JOIN users pu ON cp.created_by = pu.user_id
ORDER BY b.id DESC
LIMIT 5;
