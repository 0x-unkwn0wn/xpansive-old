-- 0024 — Espacios de conocimiento sobre las áreas editoriales existentes.

CREATE TABLE knowledge_space (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        TEXT NOT NULL UNIQUE CHECK (code ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
    name        TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '' CHECK (length(description) <= 500),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO knowledge_space (code, name, description)
VALUES (
    'computer-science',
    'Computer Science',
    'Informática, computación y disciplinas técnicas relacionadas.'
);

CREATE FUNCTION default_knowledge_space_id() RETURNS UUID AS $$
    SELECT id FROM knowledge_space WHERE code = 'computer-science'
$$ LANGUAGE SQL STABLE;

ALTER TABLE domain ADD COLUMN knowledge_space_id UUID DEFAULT default_knowledge_space_id() REFERENCES knowledge_space(id);
UPDATE domain
   SET knowledge_space_id = (SELECT id FROM knowledge_space WHERE code = 'computer-science');
ALTER TABLE domain ALTER COLUMN knowledge_space_id SET NOT NULL;
CREATE UNIQUE INDEX domain_code_per_knowledge_space
    ON domain (knowledge_space_id, code);

ALTER TABLE concept ADD COLUMN knowledge_space_id UUID DEFAULT default_knowledge_space_id() REFERENCES knowledge_space(id);
UPDATE concept
   SET knowledge_space_id = (SELECT id FROM knowledge_space WHERE code = 'computer-science');
ALTER TABLE concept ALTER COLUMN knowledge_space_id SET NOT NULL;
CREATE INDEX concept_knowledge_space_idx ON concept (knowledge_space_id);

CREATE OR REPLACE FUNCTION check_relation_knowledge_space() RETURNS trigger AS $$
DECLARE source_space UUID; target_space UUID;
BEGIN
    SELECT knowledge_space_id INTO source_space FROM concept WHERE id = NEW.source_concept_id;
    SELECT knowledge_space_id INTO target_space FROM concept WHERE id = NEW.target_concept_id;
    IF source_space IS DISTINCT FROM target_space THEN
        RAISE EXCEPTION 'Los extremos de una relación deben pertenecer al mismo espacio de conocimiento';
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_relation_knowledge_space
BEFORE INSERT OR UPDATE ON relation_version
FOR EACH ROW EXECUTE FUNCTION check_relation_knowledge_space();

CREATE OR REPLACE FUNCTION check_path_concept_knowledge_space() RETURNS trigger AS $$
DECLARE path_space UUID; concept_space UUID;
BEGIN
    SELECT d.knowledge_space_id INTO path_space
      FROM learning_path_block b
      JOIN learning_path_version pv ON pv.id = b.path_version_id
      JOIN learning_path p ON p.id = pv.path_id
      JOIN domain d ON d.id = p.domain_id
     WHERE b.id = NEW.learning_path_block_id;
    SELECT knowledge_space_id INTO concept_space FROM concept WHERE id = NEW.concept_id;
    IF path_space IS DISTINCT FROM concept_space THEN
        RAISE EXCEPTION 'Una ruta solo puede usar conceptos de su espacio de conocimiento';
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_path_concept_knowledge_space
BEFORE INSERT OR UPDATE ON learning_path_block_concept
FOR EACH ROW EXECUTE FUNCTION check_path_concept_knowledge_space();

COMMENT ON TABLE knowledge_space IS
    'Catálogo independiente de conocimiento. Sus áreas organizan rutas y sus conceptos se comparten dentro del espacio.';
