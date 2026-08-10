-- Tipo editorial y dificultad son dimensiones distintas de una ruta. El tipo se
-- versiona junto al recorrido: una reedición profunda puede convertir, por
-- ejemplo, una ruta principal en una especialización.
ALTER TABLE learning_path_version
  ADD COLUMN path_type text NOT NULL DEFAULT 'main'
    CHECK (path_type IN (
      'fundamentals', 'main', 'specialized', 'cross-cutting',
      'practical-architectural'
    ));

-- No se reescriben versiones publicadas. Se clona cada head cuya clasificación
-- cambia, incluidos bloques, usos y traducciones, y se mueve el head a la nueva
-- versión. Las instalaciones vacías reciben estos valores directamente del seed.
CREATE TEMP TABLE route_reclassification ON COMMIT DROP AS
WITH metadata(slug, path_type, difficulty) AS (VALUES
  ('fundamentos-redes', 'fundamentals', 'beginner'),
  ('de-url-a-respuesta', 'practical-architectural', 'intermediate'),
  ('como-funciona-un-contenedor', 'specialized', 'intermediate'),
  ('como-funciona-git', 'specialized', 'beginner'),
  ('de-python-a-proceso', 'cross-cutting', 'intermediate'),
  ('viaje-de-un-paquete', 'cross-cutting', 'intermediate'),
  ('web-moderna-y-confianza', 'cross-cutting', 'intermediate'),
  ('de-dockerfile-a-aplicacion', 'practical-architectural', 'intermediate'),
  ('fundamentos-bases-de-datos', 'fundamentals', 'beginner'),
  ('de-consulta-a-transaccion', 'specialized', 'intermediate'),
  ('persistencia-fiable-para-un-backend', 'practical-architectural', 'intermediate'),
  ('de-commit-a-produccion', 'main', 'intermediate'),
  ('operar-un-servicio-observable', 'practical-architectural', 'intermediate'),
  ('disenar-una-api-mantenible', 'main', 'intermediate'),
  ('estrategia-de-pruebas', 'specialized', 'intermediate'),
  ('fundamentos-de-infraestructura-cloud', 'fundamentals', 'beginner'),
  ('infraestructura-elastica-y-repetible', 'main', 'intermediate'),
  ('datos-duraderos-en-computo-efimero', 'cross-cutting', 'intermediate'),
  ('fundamentos-del-frontend', 'fundamentals', 'beginner'),
  ('aplicaciones-moviles-resilientes', 'practical-architectural', 'intermediate'),
  ('de-documento-web-a-experiencia', 'cross-cutting', 'intermediate'),
  ('de-datos-a-modelo', 'main', 'beginner'),
  ('fundamentos-ia-generativa', 'fundamentals', 'beginner'),
  ('del-almacen-al-analisis', 'main', 'intermediate'),
  ('fundamentos-sistemas-distribuidos', 'fundamentals', 'intermediate'),
  ('procesamiento-asincrono', 'specialized', 'intermediate'),
  ('servir-datos-con-baja-latencia', 'specialized', 'advanced'),
  ('disenar-productos-usables', 'main', 'beginner'),
  ('del-hardware-al-iot', 'cross-cutting', 'intermediate'),
  ('fundamentos-graficos-interactivos', 'fundamentals', 'intermediate'),
  ('fundamentos-y-modelado-de-amenazas', 'fundamentals', 'beginner'),
  ('identidad-y-acceso', 'main', 'intermediate'),
  ('seguridad-de-aplicaciones-y-operaciones', 'cross-cutting', 'advanced'),
  ('estructuras-de-datos-fundamentales', 'fundamentals', 'beginner'),
  ('analizar-y-recorrer-algoritmos', 'main', 'intermediate'),
  ('elegir-estructuras-por-sus-costes', 'practical-architectural', 'intermediate'),
  ('de-instrucciones-a-memoria', 'main', 'intermediate'),
  ('concurrencia-segura', 'specialized', 'advanced'),
  ('tipos-memoria-y-runtime', 'main', 'intermediate'),
  ('paradigmas-de-programacion', 'main', 'beginner'),
  ('construir-un-backend-web', 'main', 'intermediate'),
  ('entrega-y-comunicacion-web', 'specialized', 'intermediate'),
  ('construir-una-plataforma-de-datos', 'main', 'intermediate'),
  ('construir-rag-evaluable', 'practical-architectural', 'advanced'),
  ('gobernar-datos-de-extremo-a-extremo', 'cross-cutting', 'advanced'),
  ('privacidad-desde-el-diseno', 'fundamentals', 'beginner'),
  ('disenar-tecnologia-responsable', 'cross-cutting', 'intermediate'),
  ('software-abierto-y-sostenible', 'cross-cutting', 'intermediate')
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
FROM route_reclassification r
WHERE v.id = r.old_version_id AND v.status = 'published';

INSERT INTO learning_path_version (
  id, path_id, version_num, title, description, difficulty, path_type,
  estimated_minutes, prerequisites, learning_outcome, status, created_by
)
SELECT r.new_version_id, v.path_id, r.new_version_num, v.title, v.description,
       r.difficulty, r.path_type, v.estimated_minutes, v.prerequisites,
       v.learning_outcome, r.status, v.created_by
FROM route_reclassification r
JOIN learning_path_version v ON v.id = r.old_version_id;

CREATE TEMP TABLE route_block_reclassification ON COMMIT DROP AS
SELECT b.id AS old_block_id, gen_random_uuid() AS new_block_id,
       r.new_version_id, b.position, b.title, b.intro
FROM route_reclassification r
JOIN learning_path_block b ON b.path_version_id = r.old_version_id;

INSERT INTO learning_path_block (id, path_version_id, position, title, intro)
SELECT new_block_id, new_version_id, position, title, intro
FROM route_block_reclassification;

CREATE TEMP TABLE route_use_reclassification ON COMMIT DROP AS
SELECT u.id AS old_use_id, gen_random_uuid() AS new_use_id,
       b.new_block_id, u.concept_id, u.role, u.position, u.context, u.required
FROM route_block_reclassification b
JOIN learning_path_block_concept u
  ON u.learning_path_block_id = b.old_block_id;

INSERT INTO learning_path_block_concept (
  id, learning_path_block_id, concept_id, role, position, context, required
)
SELECT new_use_id, new_block_id, concept_id, role, position, context, required
FROM route_use_reclassification;

INSERT INTO learning_path_version_translation (
  path_version_id, locale, title, description, prerequisites, learning_outcome,
  status, source_hash, translated_by, manually_edited, manual_fields,
  quality_flags, created_at, updated_at
)
SELECT r.new_version_id, t.locale, t.title, t.description, t.prerequisites,
       t.learning_outcome, t.status, t.source_hash, t.translated_by,
       t.manually_edited, t.manual_fields, t.quality_flags, t.created_at, t.updated_at
FROM route_reclassification r
JOIN learning_path_version_translation t ON t.path_version_id = r.old_version_id;

INSERT INTO learning_path_block_translation (block_id, locale, title, intro)
SELECT b.new_block_id, t.locale, t.title, t.intro
FROM route_block_reclassification b
JOIN learning_path_block_translation t ON t.block_id = b.old_block_id;

INSERT INTO learning_path_block_concept_translation (block_concept_id, locale, context)
SELECT u.new_use_id, t.locale, t.context
FROM route_use_reclassification u
JOIN learning_path_block_concept_translation t ON t.block_concept_id = u.old_use_id;

UPDATE learning_path_head h SET current_version_id = r.new_version_id
FROM route_reclassification r WHERE h.path_id = r.path_id;

COMMENT ON COLUMN learning_path_version.path_type IS
  'Propósito editorial: fundamentos, principal, especializada, transversal o práctica/arquitectónica.';
