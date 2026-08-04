-- Los dominios son áreas editoriales: esta descripción explica qué recorrido
-- ofrecen sin convertirlos en propietarios de los conceptos.
ALTER TABLE domain
    ADD COLUMN description TEXT NOT NULL DEFAULT '';

ALTER TABLE domain
    ADD CONSTRAINT domain_description_length CHECK (char_length(description) <= 500);

UPDATE domain
SET description = 'Fundamentos de informática, programación, sistemas y redes.'
WHERE code = 'cs' AND description = '';

UPDATE domain
SET description = 'Protección de sistemas, redes y aplicaciones mediante recorridos prácticos.'
WHERE code = 'sec' AND description = '';
