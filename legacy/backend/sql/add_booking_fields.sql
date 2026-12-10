-- Add missing fields to bookings table for better booking details

ALTER TABLE bookings 
ADD COLUMN IF NOT EXISTS special_instructions TEXT NULL AFTER total_amount,
ADD COLUMN IF NOT EXISTS service_address VARCHAR(500) NULL AFTER special_instructions;
