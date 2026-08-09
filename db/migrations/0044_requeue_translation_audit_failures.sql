-- La auditoría determinista encontró defectos reales en textos largos heredados
-- (terminología obligatoria, protocolos perdidos o cifras alteradas). Se
-- regeneran selectivamente; las revisiones humanas permanecen intocables.
WITH affected(slug) AS (VALUES
  ('breadth-first-search'), ('computer-graphics'), ('event-loop'), ('http'),
  ('http-3'), ('integration-test'), ('ipv4'), ('least-privilege'),
  ('machine-learning'), ('message-queue'), ('object-storage'), ('queue'),
  ('quic'), ('reverse-proxy'), ('semantic-versioning'), ('stack'), ('subnet'),
  ('thread'), ('url')
), versions AS (
  SELECT h.current_version_id AS version_id
  FROM affected a
  JOIN concept c ON c.slug = a.slug
  JOIN concept_head h ON h.concept_id = c.id
), eligible AS (
  SELECT v.version_id
  FROM versions v
  JOIN concept_version_translation t
    ON t.concept_version_id = v.version_id AND t.locale = 'en'
  WHERE t.status NOT IN ('manual', 'reviewed')
), invalidated AS (
  UPDATE concept_version_translation t
  SET source_hash = 'pending-regeneration',
      status = 'needs_review',
      updated_at = now()
  FROM eligible e
  WHERE t.concept_version_id = e.version_id AND t.locale = 'en'
  RETURNING t.concept_version_id
)
INSERT INTO translation_job
  (target_type, target_version_id, source_locale, target_locale, status,
   attempts, available_at, last_error, updated_at)
SELECT 'concept', concept_version_id, 'es', 'en', 'pending', 0, now(), NULL, now()
FROM invalidated
ON CONFLICT (target_type, target_version_id, target_locale) DO UPDATE SET
  status = 'pending', attempts = 0, available_at = now(), last_error = NULL,
  updated_at = now();

-- Un worker anterior a la auditoría llegó a escribir este encabezado entre las
-- migraciones 0042 y 0043. Se reafirma aquí antes de reiniciar el worker nuevo.
UPDATE concept_version_translation t
SET name = 'Dynamic Typing', updated_at = now()
FROM concept c JOIN concept_head h ON h.concept_id = c.id
WHERE c.slug = 'dynamic-typing' AND t.concept_version_id = h.current_version_id
  AND t.locale = 'en' AND t.status NOT IN ('manual', 'reviewed')
  AND NOT ('name' = ANY(t.manual_fields));
