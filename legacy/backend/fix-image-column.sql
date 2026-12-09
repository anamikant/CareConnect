-- Fix image and verification_doc_url columns to support base64 data
-- Run this on your Railway database

ALTER TABLE careproviders 
MODIFY COLUMN image LONGTEXT NULL,
MODIFY COLUMN verification_doc_url LONGTEXT NULL;

-- Verify the changes
DESCRIBE careproviders;
