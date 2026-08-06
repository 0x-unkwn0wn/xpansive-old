-- Terminologia editorial ES -> EN. Las entradas son frases completas o nombres
-- de dominio inequívocos; no se aplican como sustituciones parciales ciegas.
INSERT INTO translation_glossary (source_locale, target_locale, source_text, target_text)
VALUES
  ('es', 'en', 'ruta de aprendizaje', 'Learning Path'),
  ('es', 'en', 'espacio', 'Space'),
  ('es', 'en', 'concepto', 'Concept'),
  ('es', 'en', 'relación', 'Relationship'),
  ('es', 'en', 'memoria', 'Memory'),
  ('es', 'en', 'instrucción', 'Instruction'),
  ('es', 'en', 'sistema operativo', 'Operating System')
ON CONFLICT (source_locale, target_locale, source_text) DO NOTHING;

-- Corrección comprobable del caso que motivó la auditoría. La guarda evita
-- degradar cualquier corrección editorial manual existente.
UPDATE learning_path_version_translation AS translation
SET title = 'From Instructions to Memory',
    translated_by = 'editorial-migration-0026',
    updated_at = now()
FROM learning_path_version AS source
WHERE source.id = translation.path_version_id
  AND source.title = 'De instrucciones a memoria'
  AND translation.locale = 'en'
  AND translation.manually_edited = false
  AND translation.title = 'Of instructions to memory';
