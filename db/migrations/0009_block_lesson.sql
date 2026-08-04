-- ============================================================
-- 0009_block_lesson
--
-- El bloque pasa a ensenar. Hasta aqui solo agrupaba conceptos y ponia dos
-- lineas de puente (`transition`); ahora explica los fundamentos usando los
-- conceptos del dominio, y esa explicacion es el cuerpo de la ruta:
--
--   objective  una linea: que sabra hacer quien lo termine
--   body       la explicacion, en parrafos separados por linea en blanco
--   questions  preguntas de cierre, sin respuesta guardada
--
-- El `body` enlaza conceptos con [[slug]], y el motor exige que ese slug sea de
-- un concepto DECLARADO EN EL BLOQUE: la leccion no puede apoyarse en algo que
-- no ha puesto sobre la mesa, y la ficha sigue siendo quien da la profundidad.
--
-- `transition` se renombra en vez de anadir otra columna: era la prosa del
-- bloque y sigue siendolo, solo que ahora explica en lugar de despedir.
-- ============================================================

ALTER TABLE learning_path_block RENAME COLUMN transition TO body;

ALTER TABLE learning_path_block
    ADD CONSTRAINT learning_path_block_body_check CHECK (length(body) <= 6000);

ALTER TABLE learning_path_block
    ADD COLUMN objective TEXT NOT NULL DEFAULT ''
        CHECK (length(objective) <= 300);

CREATE TABLE learning_path_block_question (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    learning_path_block_id UUID NOT NULL REFERENCES learning_path_block(id) ON DELETE CASCADE,
    position               INT NOT NULL CHECK (position > 0),
    text                   TEXT NOT NULL CHECK (length(trim(text)) BETWEEN 1 AND 240),

    UNIQUE (learning_path_block_id, position)
);

CREATE INDEX idx_learning_path_block_question_lookup
    ON learning_path_block_question (learning_path_block_id, position);
