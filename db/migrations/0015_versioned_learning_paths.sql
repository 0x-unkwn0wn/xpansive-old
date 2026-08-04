-- Rutas editoriales con las mismas garantias que conceptos y relaciones.
-- La identidad conserva dominio y slug; todo contenido mutable vive en versiones.

CREATE TABLE learning_path_version (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    path_id     UUID NOT NULL REFERENCES learning_path(id) ON DELETE CASCADE,
    version_num INT NOT NULL CHECK (version_num > 0),
    title       TEXT NOT NULL CHECK (length(trim(title)) > 0),
    description TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL CHECK (status IN ('draft','published','superseded')),
    created_by  UUID NOT NULL REFERENCES app_user(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (path_id, version_num),
    UNIQUE (path_id, id)
);

CREATE UNIQUE INDEX uniq_learning_path_published_version
    ON learning_path_version(path_id) WHERE status = 'published';

CREATE TABLE learning_path_head (
    path_id UUID PRIMARY KEY REFERENCES learning_path(id) ON DELETE CASCADE,
    current_version_id UUID NOT NULL,
    FOREIGN KEY (path_id, current_version_id)
        REFERENCES learning_path_version(path_id, id)
);

ALTER TABLE learning_path_block ADD COLUMN path_version_id UUID;

INSERT INTO learning_path_version
    (path_id, version_num, title, description, status, created_by, created_at)
SELECT id, 1, title, description, status, created_by, created_at
FROM learning_path;

INSERT INTO learning_path_head(path_id, current_version_id)
SELECT path_id, id FROM learning_path_version;

UPDATE learning_path_block b
SET path_version_id = h.current_version_id
FROM learning_path_head h
WHERE h.path_id = b.learning_path_id;

ALTER TABLE learning_path_block ALTER COLUMN path_version_id SET NOT NULL;
ALTER TABLE learning_path_block
    ADD CONSTRAINT learning_path_block_path_version_fkey
    FOREIGN KEY(path_version_id) REFERENCES learning_path_version(id) ON DELETE CASCADE;

ALTER TABLE learning_path_block DROP CONSTRAINT learning_path_block_learning_path_id_position_key;
ALTER TABLE learning_path_block DROP CONSTRAINT learning_path_block_learning_path_id_fkey;
ALTER TABLE learning_path_block DROP COLUMN learning_path_id;
ALTER TABLE learning_path_block
    ADD CONSTRAINT learning_path_block_version_position_key UNIQUE(path_version_id, position);

ALTER TABLE learning_path DROP COLUMN title;
ALTER TABLE learning_path DROP COLUMN description;
ALTER TABLE learning_path DROP COLUMN status;
ALTER TABLE learning_path DROP COLUMN updated_at;
ALTER TABLE learning_path DROP COLUMN created_by;

CREATE INDEX idx_learning_path_version_lookup ON learning_path_version(path_id, version_num);
CREATE INDEX idx_learning_path_block_version_lookup ON learning_path_block(path_version_id, position);
