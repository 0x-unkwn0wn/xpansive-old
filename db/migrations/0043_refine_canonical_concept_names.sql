-- Grafías que requieren guiones, sufijos o contexto que no se conserva en un
-- title-case mecánico del slug.
WITH names(slug, name) AS (VALUES
  ('depth-first-search', 'Depth-First Search (DFS)'),
  ('end-to-end-test', 'End-to-End Test'),
  ('event-driven-architecture', 'Event-Driven Architecture'),
  ('filesystem', 'File System'),
  ('human-computer-interaction', 'Human-Computer Interaction'),
  ('object-oriented-programming', 'Object-Oriented Programming'),
  ('rebase', 'Git Rebase'),
  ('retrieval-augmented-generation', 'Retrieval-Augmented Generation'),
  ('staging-area', 'Git Staging Area')
)
UPDATE concept_version_translation t
SET name = names.name, updated_at = now()
FROM names
JOIN concept c ON c.slug = names.slug
JOIN concept_head h ON h.concept_id = c.id
WHERE t.concept_version_id = h.current_version_id
  AND t.locale = 'en'
  AND t.status NOT IN ('manual', 'reviewed')
  AND NOT ('name' = ANY(t.manual_fields))
  AND t.name IS DISTINCT FROM names.name;
