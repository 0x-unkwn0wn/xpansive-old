-- ============================================================
-- 0004_learning_paths_mvp
--
-- El modelo inicial reservaba rutas versionadas, pero el MVP real de producto
-- necesita una ruta editorial simple: una secuencia ordenada de conceptos en un
-- dominio. No hay propuestas, versiones, ramas ni progreso de usuario.
-- ============================================================

DROP TABLE IF EXISTS snapshot_path_state;

ALTER TABLE proposal DROP CONSTRAINT IF EXISTS proposal_target_path_id_fkey;

DROP TABLE IF EXISTS learning_path_node;
DROP TABLE IF EXISTS learning_path_head;
DROP TABLE IF EXISTS learning_path_version;
DROP TABLE IF EXISTS learning_path;

CREATE TABLE learning_path (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain_id   UUID NOT NULL REFERENCES domain(id) ON DELETE CASCADE,
    title       TEXT NOT NULL CHECK (length(trim(title)) > 0),
    slug        TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    description TEXT NOT NULL DEFAULT '',
    status      TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','published')),
    created_by  UUID NOT NULL REFERENCES app_user(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_learning_path_domain_status
    ON learning_path (domain_id, status, title);

CREATE TABLE learning_path_node (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    learning_path_id UUID NOT NULL REFERENCES learning_path(id) ON DELETE CASCADE,
    concept_id       UUID NOT NULL REFERENCES concept(id),
    position         INT NOT NULL CHECK (position > 0),
    UNIQUE (learning_path_id, position)
);

CREATE INDEX idx_learning_path_node_lookup
    ON learning_path_node (learning_path_id, position);

ALTER TABLE proposal
    ADD CONSTRAINT proposal_target_path_id_fkey
    FOREIGN KEY (target_path_id) REFERENCES learning_path(id);
