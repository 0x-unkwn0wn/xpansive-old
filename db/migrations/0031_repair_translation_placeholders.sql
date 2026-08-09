-- Versiones antiguas de LibreTranslate separaron los guiones bajos de los
-- marcadores __PHOENIX_n__. El resultado se persistio antes de poder restaurar
-- el codigo protegido. Se regenera solo body; cualquier otro campo manual sigue
-- protegido.
UPDATE concept_version_translation
SET manual_fields = array_remove(manual_fields, 'body'),
    manually_edited = cardinality(array_remove(manual_fields, 'body')) > 0,
    status = 'needs_review',
    updated_at = now()
WHERE body ILIKE '%PHOENIX%';

INSERT INTO translation_job (
  target_type, target_version_id, source_locale, target_locale,
  status, attempts, available_at, last_error, updated_at
)
SELECT 'concept', concept_version_id, 'es', locale,
       'pending', 0, now(), NULL, now()
FROM concept_version_translation
WHERE body ILIKE '%PHOENIX%'
ON CONFLICT (target_type, target_version_id, target_locale)
DO UPDATE SET status = 'pending', attempts = 0, available_at = now(),
              last_error = NULL, updated_at = now();

