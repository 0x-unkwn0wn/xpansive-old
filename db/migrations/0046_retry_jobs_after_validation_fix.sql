-- La 0045 solo reconocía el mensaje antiguo de restauración. Reabre también
-- los fallos que llegaron envueltos por la cadena de proveedores. Los estados
-- manual/reviewed siguen protegidos dentro del worker.
UPDATE translation_job
SET status = 'pending', attempts = 0, available_at = now(), updated_at = now()
WHERE status = 'failed' AND target_locale = 'en';
