-- ============================================================
-- 0005_learning_path_steps
--
-- Convierte el MVP de rutas desde una lista plana de conceptos a una secuencia
-- de pasos. Es idempotente para entornos donde 0004 ya fue editada antes de
-- aplicarse.
-- ============================================================

CREATE TABLE IF NOT EXISTS learning_path_step (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    learning_path_id UUID NOT NULL REFERENCES learning_path(id) ON DELETE CASCADE,
    position         INT NOT NULL CHECK (position > 0),
    title            TEXT NOT NULL CHECK (length(trim(title)) > 0),
    summary          TEXT NOT NULL DEFAULT '',
    UNIQUE (learning_path_id, position)
);

CREATE INDEX IF NOT EXISTS idx_learning_path_step_lookup
    ON learning_path_step (learning_path_id, position);

CREATE TABLE IF NOT EXISTS learning_path_step_concept (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    learning_path_step_id UUID NOT NULL REFERENCES learning_path_step(id) ON DELETE CASCADE,
    concept_id            UUID NOT NULL REFERENCES concept(id),
    role                  TEXT NOT NULL CHECK (role IN ('primary','support'))
);

CREATE INDEX IF NOT EXISTS idx_learning_path_step_concept_lookup
    ON learning_path_step_concept (learning_path_step_id);

DO $$
BEGIN
    IF to_regclass('public.learning_path_node') IS NOT NULL THEN
        INSERT INTO learning_path_step (learning_path_id, position, title, summary)
        SELECT
            lpn.learning_path_id,
            lpn.position,
            cv.name,
            ''
        FROM learning_path_node lpn
        JOIN concept_head ch ON ch.concept_id = lpn.concept_id
        JOIN concept_version cv ON cv.id = ch.current_version_id
        ON CONFLICT (learning_path_id, position) DO NOTHING;

        INSERT INTO learning_path_step_concept (learning_path_step_id, concept_id, role)
        SELECT
            lps.id,
            lpn.concept_id,
            'primary'
        FROM learning_path_node lpn
        JOIN learning_path_step lps
          ON lps.learning_path_id = lpn.learning_path_id
         AND lps.position = lpn.position;

        DROP TABLE learning_path_node;
    END IF;
END $$;
