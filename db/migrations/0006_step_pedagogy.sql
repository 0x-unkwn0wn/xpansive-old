-- ============================================================
-- 0006_step_pedagogy
--
-- El paso deja de ser un rotulo sobre una lista de conceptos y pasa a ser una
-- unidad de aprendizaje: objetivo, contexto, criterios de finalizacion y
-- comprobaciones.
--
-- Lo que NO gana es cuerpo. El conocimiento sustantivo sigue viviendo en los
-- conceptos, que son los unicos que pasan por propuesta, validacion y revision.
-- Esa frontera la sostiene el esquema, no la buena fe de quien escribe:
--
--   - objetivo y contexto caben en un parrafo corto (500 caracteres), no en un
--     articulo;
--   - cada criterio o comprobacion es una linea (240);
--   - una comprobacion apunta OBLIGATORIAMENTE a un concepto del propio paso,
--     via la FK compuesta contra learning_path_step_concept. Una comprobacion
--     que no se puede anclar significa que falta un concepto en el grafo, no
--     que falte texto en la ruta.
-- ============================================================

ALTER TABLE learning_path_step
    ADD COLUMN objective TEXT NOT NULL DEFAULT ''
        CHECK (length(objective) <= 500),
    ADD COLUMN context TEXT NOT NULL DEFAULT ''
        CHECK (length(context) <= 500);

-- Un concepto no se repite dentro de un paso: dos roles para el mismo concepto
-- no afirman nada. De paso, este UNIQUE es lo que permite que una comprobacion
-- referencie el par (paso, concepto) con una sola FK.
ALTER TABLE learning_path_step_concept
    ADD CONSTRAINT uniq_step_concept UNIQUE (learning_path_step_id, concept_id);

CREATE TABLE learning_path_step_item (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    learning_path_step_id UUID NOT NULL REFERENCES learning_path_step(id) ON DELETE CASCADE,
    kind                  TEXT NOT NULL CHECK (kind IN ('criterion','check')),
    position              INT NOT NULL CHECK (position > 0),
    text                  TEXT NOT NULL CHECK (length(trim(text)) BETWEEN 1 AND 240),
    concept_id            UUID,

    UNIQUE (learning_path_step_id, kind, position),

    -- Un criterio puede quedarse sin anclar ("sabes cuando NO usar esto"); una
    -- comprobacion sin concepto seria una afirmacion suelta, justo lo que esta
    -- tabla existe para impedir.
    CONSTRAINT check_item_is_anchored
        CHECK (kind <> 'check' OR concept_id IS NOT NULL),

    -- MATCH SIMPLE (el de serie): con concept_id NULL la FK no se comprueba, que
    -- es exactamente lo que necesita un criterio sin anclar. Con concept_id
    -- puesto, obliga a que ese concepto este en ESTE paso, no solo en la ruta.
    CONSTRAINT fk_item_concept_in_step
        FOREIGN KEY (learning_path_step_id, concept_id)
        REFERENCES learning_path_step_concept (learning_path_step_id, concept_id)
        ON DELETE CASCADE
);

CREATE INDEX idx_learning_path_step_item_lookup
    ON learning_path_step_item (learning_path_step_id, kind, position);
