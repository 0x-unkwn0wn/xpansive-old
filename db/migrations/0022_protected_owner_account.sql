-- La cuenta propietaria no puede ser administrada por otra cuenta, aunque
-- tambien tenga rol admin. La marca persiste aunque cambie su username.
ALTER TABLE app_user
    ADD COLUMN is_protected BOOLEAN NOT NULL DEFAULT FALSE;

UPDATE app_user
SET is_protected = TRUE
WHERE username = '0x-unkwn0wn';

