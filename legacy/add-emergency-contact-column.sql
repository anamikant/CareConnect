-- Add emergency_contact column to bookings table
-- Run this on your Railway database

ALTER TABLE bookings 
ADD COLUMN emergency_contact VARCHAR(50) NULL;

-- Verify the column was added
DESCRIBE bookings;
