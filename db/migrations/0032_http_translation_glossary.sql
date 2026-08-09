INSERT INTO translation_glossary (source_locale, target_locale, source_text, target_text)
VALUES
  ('es', 'en', 'peticion-respuesta', 'request-response'),
  ('es', 'en', 'peticion', 'request'),
  ('es', 'en', 'sin estado', 'stateless'),
  ('es', 'en', 'codigos de estado', 'status codes'),
  ('es', 'en', 'cabeceras', 'headers'),
  ('es', 'en', 'multiplexado', 'multiplexing')
ON CONFLICT (source_locale, target_locale, source_text) DO UPDATE
SET target_text = excluded.target_text, updated_at = now();

UPDATE translation_job AS job
SET status = 'pending', attempts = 0, available_at = now(),
    last_error = NULL, updated_at = now()
FROM concept_version AS version
WHERE job.target_type = 'concept'
  AND job.target_version_id = version.id
  AND job.target_locale = 'en'
  AND version.name = 'HTTP';

