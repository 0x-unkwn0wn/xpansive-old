-- 0054 — The knowledge space is the ontology boundary.
-- Existing relation types become the Computer Science vocabulary; no relation
-- or public slug changes as part of this migration.

ALTER TABLE relation_type
  ADD COLUMN knowledge_space_id uuid REFERENCES knowledge_space(id),
  ADD COLUMN description text NOT NULL DEFAULT '' CHECK (length(description) <= 1000),
  ADD COLUMN active boolean NOT NULL DEFAULT true;

-- Categories are ontology metadata, not a closed core vocabulary.
ALTER TABLE relation_type DROP CONSTRAINT relation_type_semantic_group_check;
ALTER TABLE relation_type ADD CONSTRAINT relation_type_semantic_group_slug
  CHECK (semantic_group ~ '^[a-z0-9]+(?:[-_][a-z0-9]+)*$');

UPDATE relation_type
SET knowledge_space_id = (SELECT id FROM knowledge_space WHERE code = 'computer-science');

ALTER TABLE relation_type ALTER COLUMN knowledge_space_id SET NOT NULL;
ALTER TABLE relation_type ALTER COLUMN knowledge_space_id SET DEFAULT default_knowledge_space_id();
ALTER TABLE relation_type DROP CONSTRAINT relation_type_code_key;
ALTER TABLE relation_type ADD CONSTRAINT relation_type_code_per_space UNIQUE (knowledge_space_id, code);
CREATE INDEX relation_type_space_active_idx
  ON relation_type (knowledge_space_id, active, display_priority, code);

CREATE FUNCTION check_relation_space() RETURNS TRIGGER AS $$
DECLARE source_space uuid; target_space uuid; type_space uuid;
BEGIN
  SELECT knowledge_space_id INTO source_space FROM concept WHERE id = NEW.source_concept_id;
  SELECT knowledge_space_id INTO target_space FROM concept WHERE id = NEW.target_concept_id;
  SELECT knowledge_space_id INTO type_space FROM relation_type WHERE id = NEW.relation_type_id;
  IF source_space IS DISTINCT FROM target_space THEN
    RAISE EXCEPTION 'Una relacion no puede cruzar espacios de conocimiento';
  END IF;
  IF source_space IS DISTINCT FROM type_space THEN
    RAISE EXCEPTION 'El tipo de relacion no pertenece al espacio de los conceptos';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_relation_space
BEFORE INSERT OR UPDATE OF source_concept_id, target_concept_id, relation_type_id
ON relation_version FOR EACH ROW EXECUTE FUNCTION check_relation_space();

-- Optional advanced structure. A simple route continues to be represented only
-- by its ordered block concepts; edges are added only for branching/partial order.
CREATE TABLE learning_path_edge (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path_version_id uuid NOT NULL REFERENCES learning_path_version(id) ON DELETE CASCADE,
  source_item_id uuid NOT NULL REFERENCES learning_path_block_concept(id) ON DELETE CASCADE,
  target_item_id uuid NOT NULL REFERENCES learning_path_block_concept(id) ON DELETE CASCADE,
  kind text NOT NULL DEFAULT 'sequence'
    CHECK (kind IN ('sequence', 'prerequisite', 'alternative')),
  required boolean NOT NULL DEFAULT true,
  label text NOT NULL DEFAULT '' CHECK (length(label) <= 240),
  CHECK (source_item_id <> target_item_id),
  UNIQUE (path_version_id, source_item_id, target_item_id, kind)
);
CREATE INDEX learning_path_edge_version_idx ON learning_path_edge (path_version_id);

CREATE FUNCTION check_learning_path_edge_version() RETURNS TRIGGER AS $$
DECLARE source_version uuid; target_version uuid;
BEGIN
  SELECT b.path_version_id INTO source_version
    FROM learning_path_block_concept i JOIN learning_path_block b ON b.id=i.learning_path_block_id
    WHERE i.id=NEW.source_item_id;
  SELECT b.path_version_id INTO target_version
    FROM learning_path_block_concept i JOIN learning_path_block b ON b.id=i.learning_path_block_id
    WHERE i.id=NEW.target_item_id;
  IF source_version IS DISTINCT FROM NEW.path_version_id OR target_version IS DISTINCT FROM NEW.path_version_id THEN
    RAISE EXCEPTION 'Los extremos de una arista pedagogica deben pertenecer a la misma version de ruta';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;
CREATE TRIGGER trg_learning_path_edge_version BEFORE INSERT OR UPDATE ON learning_path_edge
FOR EACH ROW EXECUTE FUNCTION check_learning_path_edge_version();
