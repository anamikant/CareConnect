-- Add seeker-specific columns to users table
ALTER TABLE users 
ADD COLUMN address VARCHAR(255) NULL,
ADD COLUMN phone VARCHAR(50) NULL,
ADD COLUMN emergency_contact VARCHAR(100) NULL;