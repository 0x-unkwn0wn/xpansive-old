ALTER TABLE learning_path_version
  ADD COLUMN difficulty text NOT NULL DEFAULT 'beginner'
    CHECK (difficulty IN ('beginner', 'intermediate', 'advanced')),
  ADD COLUMN estimated_minutes integer NOT NULL DEFAULT 60
    CHECK (estimated_minutes BETWEEN 1 AND 10000),
  ADD COLUMN prerequisites text[] NOT NULL DEFAULT '{}',
  ADD COLUMN learning_outcome text NOT NULL DEFAULT '';
