-- ============================================================
-- 0010_block_editorial_intro
--
-- Las rutas guian; no ensenan. El bloque deja de ser una leccion con objetivo,
-- cuerpo y preguntas, y vuelve a ser una introduccion editorial breve que
-- prepara al lector para abrir los conceptos.
-- ============================================================

DROP TABLE IF EXISTS learning_path_block_question;

ALTER TABLE learning_path_block
    DROP COLUMN IF EXISTS objective;

ALTER TABLE learning_path_block
    DROP CONSTRAINT IF EXISTS learning_path_block_body_check;

ALTER TABLE learning_path_block
    RENAME COLUMN body TO intro;

UPDATE learning_path_block
SET intro = left(regexp_replace(intro, '\s+', ' ', 'g'), 900);

ALTER TABLE learning_path_block
    ADD CONSTRAINT learning_path_block_intro_check CHECK (length(intro) <= 900);
