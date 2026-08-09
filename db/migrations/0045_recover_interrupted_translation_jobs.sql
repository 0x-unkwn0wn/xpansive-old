-- Una parada del proceso puede dejar trabajos en `processing` para siempre.
-- Durante este despliegue el worker se detiene antes de migrar, por lo que todos
-- los que sigan en ese estado son reclamaciones abandonadas y pueden reintentarse.
UPDATE translation_job
SET status = 'pending', available_at = now(), updated_at = now(),
    last_error = concat_ws(' | ', last_error, 'Recuperado tras reinicio del worker.')
WHERE status = 'processing';

-- Los fallos por marcadores de Qwen quedan resueltos por la restauración
-- tolerante. Se reabren sin tocar traducciones revisadas por personas.
UPDATE translation_job j
SET status = 'pending', attempts = 0, available_at = now(), updated_at = now()
WHERE j.status = 'failed'
  AND j.target_locale = 'en'
  AND j.last_error ILIKE '%marcador protegido%';
