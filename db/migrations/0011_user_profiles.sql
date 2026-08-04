-- Perfil editable separado de credenciales y permisos.
ALTER TABLE app_user
    ADD COLUMN bio TEXT NOT NULL DEFAULT '';

ALTER TABLE app_user
    ADD CONSTRAINT app_user_bio_check CHECK (length(bio) <= 1000);
