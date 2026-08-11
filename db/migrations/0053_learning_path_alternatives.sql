ALTER TABLE learning_path_version
  ADD COLUMN selection_priority integer NOT NULL DEFAULT 100 CHECK (selection_priority BETWEEN 0 AND 1000),
  ADD COLUMN goal_codes text[] NOT NULL DEFAULT '{}';

CREATE TABLE learning_path_alternative (
  path_version_id uuid NOT NULL REFERENCES learning_path_version(id) ON DELETE CASCADE,
  alternative_path_id uuid NOT NULL REFERENCES learning_path(id),
  relationship text NOT NULL CHECK (relationship IN ('substitutable', 'complementary')),
  goal_codes text[] NOT NULL DEFAULT '{}',
  rationale text NOT NULL DEFAULT '' CHECK (length(rationale) <= 1000),
  PRIMARY KEY (path_version_id, alternative_path_id),
  CHECK (cardinality(goal_codes) <= 20)
);

CREATE INDEX learning_path_alternative_target_idx ON learning_path_alternative (alternative_path_id, path_version_id);
CREATE INDEX learning_path_version_goals_idx ON learning_path_version USING gin (goal_codes);
