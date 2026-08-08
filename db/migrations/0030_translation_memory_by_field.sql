-- Una correccion puntual protege solo los campos tocados. Las filas historicas
-- manuales se consideran completamente manuales: no hay historial para deducir
-- con seguridad que campo corrigio una persona.
ALTER TABLE concept_version_translation
  ADD COLUMN manual_fields TEXT[] NOT NULL DEFAULT '{}'
  CHECK (manual_fields <@ ARRAY['name','aliases','summary','body']::TEXT[]);

UPDATE concept_version_translation
SET manual_fields = ARRAY['name','aliases','summary','body']::TEXT[]
WHERE manually_edited = true;

ALTER TABLE learning_path_version_translation
  ADD COLUMN manual_fields TEXT[] NOT NULL DEFAULT '{}'
  CHECK (manual_fields <@ ARRAY['title','description','prerequisites','learning_outcome']::TEXT[]);

UPDATE learning_path_version_translation
SET manual_fields = ARRAY['title','description','prerequisites','learning_outcome']::TEXT[]
WHERE manually_edited = true;

