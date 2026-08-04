-- ============================================================
-- 0008_learning_path_blocks
--
-- Un "paso" sugeria un lugar por el que se pasa, y acabo teniendo pagina propia,
-- navegacion y prosa: otra vez una leccion. Un BLOQUE no es un lugar, es un
-- agrupamiento — reune conceptos relacionados dentro de la narrativa de la ruta
-- y no se visita, se lee dentro de la propia ruta.
--
-- `summary` pasa a llamarse `transition` porque cambia de dueno: ya no describe
-- el bloque, sino el puente hacia el SIGUIENTE. Por eso puede ir vacia (el
-- ultimo bloque no lleva a ninguna parte) y por eso se dibuja al final.
--
-- Renombrar y no recrear: las filas sembradas y sus conceptos se conservan.
-- ============================================================

ALTER TABLE learning_path_step RENAME TO learning_path_block;
ALTER TABLE learning_path_block RENAME COLUMN summary TO transition;

ALTER TABLE learning_path_block RENAME CONSTRAINT learning_path_step_pkey
    TO learning_path_block_pkey;
ALTER TABLE learning_path_block
    RENAME CONSTRAINT learning_path_step_learning_path_id_position_key
    TO learning_path_block_learning_path_id_position_key;
ALTER TABLE learning_path_block
    RENAME CONSTRAINT learning_path_step_learning_path_id_fkey
    TO learning_path_block_learning_path_id_fkey;
ALTER TABLE learning_path_block
    RENAME CONSTRAINT learning_path_step_position_check
    TO learning_path_block_position_check;
ALTER TABLE learning_path_block
    RENAME CONSTRAINT learning_path_step_title_check
    TO learning_path_block_title_check;
ALTER INDEX idx_learning_path_step_lookup RENAME TO idx_learning_path_block_lookup;

ALTER TABLE learning_path_step_concept RENAME TO learning_path_block_concept;
ALTER TABLE learning_path_block_concept
    RENAME COLUMN learning_path_step_id TO learning_path_block_id;

ALTER TABLE learning_path_block_concept
    RENAME CONSTRAINT learning_path_step_concept_pkey
    TO learning_path_block_concept_pkey;
ALTER TABLE learning_path_block_concept
    RENAME CONSTRAINT learning_path_step_concept_learning_path_step_id_fkey
    TO learning_path_block_concept_learning_path_block_id_fkey;
ALTER TABLE learning_path_block_concept
    RENAME CONSTRAINT learning_path_step_concept_concept_id_fkey
    TO learning_path_block_concept_concept_id_fkey;
ALTER TABLE learning_path_block_concept
    RENAME CONSTRAINT learning_path_step_concept_role_check
    TO learning_path_block_concept_role_check;
ALTER TABLE learning_path_block_concept
    RENAME CONSTRAINT uniq_step_concept TO uniq_block_concept;
ALTER INDEX idx_learning_path_step_concept_lookup
    RENAME TO idx_learning_path_block_concept_lookup;
