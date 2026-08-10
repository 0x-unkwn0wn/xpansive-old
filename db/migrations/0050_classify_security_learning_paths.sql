-- Completa la clasificación de las rutas históricas del seed SEC, que vive
-- separado del catálogo panorámico. Como en 0049, crea versiones nuevas.
CREATE TEMP TABLE security_route_reclassification ON COMMIT DROP AS
WITH metadata(slug, path_type, difficulty) AS (VALUES
  ('analisis-de-trafico', 'specialized', 'intermediate'),
  ('seguridad-web', 'practical-architectural', 'intermediate'),
  ('confianza-criptografica', 'specialized', 'intermediate'),
  ('aislamiento-de-contenedores', 'specialized', 'advanced')
)
SELECT lp.id AS path_id, h.current_version_id AS old_version_id,
       gen_random_uuid() AS new_version_id, v.version_num + 1 AS new_version_num,
       metadata.path_type, metadata.difficulty, v.status
FROM metadata
JOIN learning_path lp ON lp.slug = metadata.slug
JOIN learning_path_head h ON h.path_id = lp.id
JOIN learning_path_version v ON v.id = h.current_version_id
WHERE v.path_type IS DISTINCT FROM metadata.path_type
   OR v.difficulty IS DISTINCT FROM metadata.difficulty;

UPDATE learning_path_version v SET status = 'superseded'
FROM security_route_reclassification r
WHERE v.id = r.old_version_id AND v.status = 'published';

INSERT INTO learning_path_version (
  id, path_id, version_num, title, description, difficulty, path_type,
  estimated_minutes, prerequisites, learning_outcome, status, created_by
)
SELECT r.new_version_id, v.path_id, r.new_version_num, v.title, v.description,
       r.difficulty, r.path_type, v.estimated_minutes, v.prerequisites,
       v.learning_outcome, r.status, v.created_by
FROM security_route_reclassification r
JOIN learning_path_version v ON v.id = r.old_version_id;

CREATE TEMP TABLE security_block_reclassification ON COMMIT DROP AS
SELECT b.id AS old_block_id, gen_random_uuid() AS new_block_id,
       r.new_version_id, b.position, b.title, b.intro
FROM security_route_reclassification r
JOIN learning_path_block b ON b.path_version_id = r.old_version_id;

INSERT INTO learning_path_block (id, path_version_id, position, title, intro)
SELECT new_block_id, new_version_id, position, title, intro
FROM security_block_reclassification;

CREATE TEMP TABLE security_use_reclassification ON COMMIT DROP AS
SELECT u.id AS old_use_id, gen_random_uuid() AS new_use_id,
       b.new_block_id, u.concept_id, u.role, u.position, u.context, u.required
FROM security_block_reclassification b
JOIN learning_path_block_concept u
  ON u.learning_path_block_id = b.old_block_id;

INSERT INTO learning_path_block_concept (
  id, learning_path_block_id, concept_id, role, position, context, required
)
SELECT new_use_id, new_block_id, concept_id, role, position, context, required
FROM security_use_reclassification;

INSERT INTO learning_path_version_translation (
  path_version_id, locale, title, description, prerequisites, learning_outcome,
  status, source_hash, translated_by, manually_edited, manual_fields,
  quality_flags, created_at, updated_at
)
SELECT r.new_version_id, t.locale, t.title, t.description, t.prerequisites,
       t.learning_outcome, t.status, t.source_hash, t.translated_by,
       t.manually_edited, t.manual_fields, t.quality_flags, t.created_at, t.updated_at
FROM security_route_reclassification r
JOIN learning_path_version_translation t ON t.path_version_id = r.old_version_id;

INSERT INTO learning_path_block_translation (block_id, locale, title, intro)
SELECT b.new_block_id, t.locale, t.title, t.intro
FROM security_block_reclassification b
JOIN learning_path_block_translation t ON t.block_id = b.old_block_id;

INSERT INTO learning_path_block_concept_translation (block_concept_id, locale, context)
SELECT u.new_use_id, t.locale, t.context
FROM security_use_reclassification u
JOIN learning_path_block_concept_translation t ON t.block_concept_id = u.old_use_id;

UPDATE learning_path_head h SET current_version_id = r.new_version_id
FROM security_route_reclassification r WHERE h.path_id = r.path_id;
