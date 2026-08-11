CREATE TABLE learning_path_prerequisite (
  path_version_id uuid NOT NULL REFERENCES learning_path_version(id) ON DELETE CASCADE,
  concept_id uuid NOT NULL REFERENCES concept(id),
  required boolean NOT NULL DEFAULT true,
  PRIMARY KEY (path_version_id, concept_id)
);

CREATE TABLE learning_path_objective (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path_version_id uuid NOT NULL REFERENCES learning_path_version(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (code ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 180),
  description text NOT NULL DEFAULT '' CHECK (length(description) <= 1000),
  position integer NOT NULL CHECK (position > 0),
  UNIQUE (path_version_id, code),
  UNIQUE (path_version_id, position)
);

CREATE TABLE learning_path_objective_concept (
  objective_id uuid NOT NULL REFERENCES learning_path_objective(id) ON DELETE CASCADE,
  concept_id uuid NOT NULL REFERENCES concept(id),
  PRIMARY KEY (objective_id, concept_id)
);

CREATE TABLE learning_path_outcome (
  path_version_id uuid NOT NULL REFERENCES learning_path_version(id) ON DELETE CASCADE,
  concept_id uuid NOT NULL REFERENCES concept(id),
  proficiency text NOT NULL CHECK (proficiency IN ('awareness', 'understanding', 'application', 'mastery')),
  PRIMARY KEY (path_version_id, concept_id)
);

CREATE INDEX learning_path_prerequisite_concept_idx ON learning_path_prerequisite (concept_id, path_version_id);
CREATE INDEX learning_path_outcome_concept_idx ON learning_path_outcome (concept_id, path_version_id);
CREATE INDEX learning_path_objective_version_idx ON learning_path_objective (path_version_id, position);
