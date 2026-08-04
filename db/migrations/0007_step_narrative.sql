-- ============================================================
-- 0007_step_narrative
--
-- Retira la estructura pedagogica que anadio 0006. Al probarla se vio que un
-- paso con objetivo, contexto, criterios y comprobaciones se lee como una
-- leccion pequena, y una ruta no ensena: ordena.
--
-- Un paso vuelve a ser titulo + introduccion + conceptos. La introduccion
-- (`summary`) no explica los conceptos, explica por que se llega aqui y que
-- prepara para el paso siguiente. Todo lo tecnico sigue viviendo en las fichas.
--
-- Se conserva uniq_step_concept, que no era pedagogia: impide que el mismo
-- concepto aparezca dos veces en un paso.
-- ============================================================

DROP TABLE IF EXISTS learning_path_step_item;

ALTER TABLE learning_path_step
    DROP COLUMN IF EXISTS objective,
    DROP COLUMN IF EXISTS context;
