-- Archivado reversible: conserva identidad, autoria y credenciales, pero corta
-- el acceso y permite ocultar cuentas antiguas del directorio habitual.
ALTER TABLE app_user
    ADD COLUMN archived_at TIMESTAMPTZ;

