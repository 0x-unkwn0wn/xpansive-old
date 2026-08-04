-- Version contra la que el autor preparo el cambio. Es polimorfica por kind:
-- concept_version, relation_version o learning_path_version.
ALTER TABLE proposal ADD COLUMN base_version_id UUID;

UPDATE proposal p SET base_version_id = h.current_version_id
FROM concept_head h WHERE p.target_concept_id = h.concept_id
  AND p.kind <> 'create_concept';
UPDATE proposal p SET base_version_id = h.current_version_id
FROM relation_head h WHERE p.target_relation_id = h.relation_id
  AND p.kind <> 'create_relation';
UPDATE proposal p SET base_version_id = h.current_version_id
FROM learning_path_head h WHERE p.target_path_id = h.path_id
  AND p.kind <> 'create_path';

CREATE INDEX idx_proposal_base_version ON proposal(base_version_id)
    WHERE base_version_id IS NOT NULL;

-- Las creaciones no tienen base; toda operacion sobre una identidad existente si.
ALTER TABLE proposal ADD CONSTRAINT proposal_base_version_shape CHECK (
    (kind IN ('create_concept','create_relation','create_path') AND base_version_id IS NULL)
    OR
    (kind NOT IN ('create_concept','create_relation','create_path') AND base_version_id IS NOT NULL)
);
