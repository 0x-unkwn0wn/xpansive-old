-- Corrige inmediatamente las filas ya generadas y hace que los workers que ya
-- estaban arrancados vean también la forma canónica a través del glosario.
UPDATE translation_glossary
SET target_text = 'Breadth-First Search (BFS)',
    note = 'Nombre canónico del algoritmo BFS. Nunca wide search.',
    updated_at = now()
WHERE source_locale = 'es' AND target_locale = 'en'
  AND source_text IN ('búsqueda en anchura', 'busqueda en anchura');

UPDATE translation_glossary
SET target_text = 'Garbage Collection',
    note = 'Nombre canónico de gestión de memoria. Nunca waste collection.',
    updated_at = now()
WHERE source_locale = 'es' AND target_locale = 'en'
  AND source_text IN ('recolección de basura', 'recoleccion de basura');

UPDATE concept_version_translation t
SET name = canonical.name, updated_at = now()
FROM (
  SELECT h.current_version_id AS version_id,
         CASE c.slug
           WHEN 'breadth-first-search' THEN 'Breadth-First Search (BFS)'
           WHEN 'garbage-collection' THEN 'Garbage Collection'
         END AS name
  FROM concept c
  JOIN concept_head h ON h.concept_id = c.id
  WHERE c.slug IN ('breadth-first-search', 'garbage-collection')
) canonical
WHERE t.concept_version_id = canonical.version_id
  AND t.locale = 'en'
  AND t.status NOT IN ('manual', 'reviewed');
