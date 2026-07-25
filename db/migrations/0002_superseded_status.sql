-- ============================================================
-- ESTADO `superseded`
--
-- Problema que resuelve:
--   uniq_published_relation es un indice sobre relation_version con
--   WHERE status = 'published'. Como las versiones nunca se reescribian, una
--   version antigua seguia siendo 'published' para siempre y reservaba su trio
--   (origen, tipo, destino) de por vida. Consecuencia: no se podia anadir una
--   fuente a una relacion, ni volver a un tipo ya usado, ni recrear una arista
--   deprecada.
--
--   La raiz era que 'published' significaba dos cosas a la vez: "es la version
--   vigente" y "lo fue en algun momento".
--
-- Semantica de estados, ahora explicita e igual para las tres entidades
-- (concepto, relacion y ruta de aprendizaje):
--
--   draft       borrador, nunca publicado
--   in_review   en revision
--   published   version VIGENTE, la que apunta *_head
--   superseded  fue publicada y una version posterior la sustituyo
--   deprecated  la entidad ya no esta vigente conceptualmente
--   rejected    version que nunca se acepto
--
-- La inmutabilidad se entiende como CONTENIDO inmutable: el estado editorial de
-- una version puede evolucionar (published -> superseded). La auditoria de que
-- paso y cuando la conserva graph_event.
-- ============================================================

-- ============================================
-- 1. Ampliar los CHECK de estado
-- ============================================
ALTER TABLE concept_version DROP CONSTRAINT concept_version_status_check;
ALTER TABLE concept_version ADD CONSTRAINT concept_version_status_check
    CHECK (status IN ('draft','in_review','published','superseded','deprecated','rejected'));

ALTER TABLE relation_version DROP CONSTRAINT relation_version_status_check;
ALTER TABLE relation_version ADD CONSTRAINT relation_version_status_check
    CHECK (status IN ('draft','in_review','published','superseded','deprecated','rejected'));

ALTER TABLE learning_path_version DROP CONSTRAINT learning_path_version_status_check;
ALTER TABLE learning_path_version ADD CONSTRAINT learning_path_version_status_check
    CHECK (status IN ('draft','in_review','published','superseded','deprecated'));

-- Exigir clasificacion tambien a las versiones superseded: una version superada
-- estuvo publicada, asi que tuvo que tener kind_id. Sin esto, el CHECK original
-- dejaria de cubrirlas al pasar de 'published' a 'superseded'.
ALTER TABLE concept_version DROP CONSTRAINT concept_version_check;
ALTER TABLE concept_version ADD CONSTRAINT concept_version_check
    CHECK (status NOT IN ('published','superseded') OR kind_id IS NOT NULL);

-- ============================================
-- 2. Backfill: toda version 'published' que no sea la vigente pasa a superseded
-- ============================================
UPDATE concept_version cv
   SET status = 'superseded'
 WHERE cv.status = 'published'
   AND NOT EXISTS (
       SELECT 1 FROM concept_head h WHERE h.current_version_id = cv.id
   );

UPDATE relation_version rv
   SET status = 'superseded'
 WHERE rv.status = 'published'
   AND NOT EXISTS (
       SELECT 1 FROM relation_head h WHERE h.current_version_id = rv.id
   );

UPDATE learning_path_version pv
   SET status = 'superseded'
 WHERE pv.status = 'published'
   AND NOT EXISTS (
       SELECT 1 FROM learning_path_head h WHERE h.current_version_id = pv.id
   );

-- ============================================
-- 3. Hacer la semantica autoexigible
--
-- Con 'published' significando "vigente", una entidad no puede tener dos
-- versiones publicadas a la vez. Estos indices lo garantizan, y de paso obligan
-- a que el merge haga las cosas en el orden correcto: primero superseder la
-- version vigente, despues insertar la nueva como publicada. Si algun dia se
-- invierte ese orden, la base lo para en vez de dejar dos versiones vigentes.
--
-- Permiten CERO versiones publicadas: es el caso de una entidad deprecada.
-- ============================================
CREATE UNIQUE INDEX uniq_published_concept_version
    ON concept_version (concept_id) WHERE status = 'published';

CREATE UNIQUE INDEX uniq_published_relation_version
    ON relation_version (relation_id) WHERE status = 'published';

CREATE UNIQUE INDEX uniq_published_path_version
    ON learning_path_version (path_id) WHERE status = 'published';

-- ============================================
-- 4. Coherencia entre head y estado
--
-- El head debe apuntar a una version vigente: 'published' si la entidad esta
-- viva, o 'deprecated' si se retiro. Nunca a una 'superseded', que por
-- definicion ya fue sustituida, ni a un borrador.
-- ============================================
CREATE OR REPLACE FUNCTION check_head_points_to_current() RETURNS trigger AS $$
DECLARE version_status TEXT;
BEGIN
    IF TG_TABLE_NAME = 'concept_head' THEN
        SELECT status INTO version_status FROM concept_version WHERE id = NEW.current_version_id;
    ELSIF TG_TABLE_NAME = 'relation_head' THEN
        SELECT status INTO version_status FROM relation_version WHERE id = NEW.current_version_id;
    ELSE
        SELECT status INTO version_status FROM learning_path_version WHERE id = NEW.current_version_id;
    END IF;

    IF version_status NOT IN ('published','deprecated') THEN
        RAISE EXCEPTION
            'el head no puede apuntar a una version en estado %: debe ser published o deprecated',
            version_status;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_concept_head_current
AFTER INSERT OR UPDATE ON concept_head
FOR EACH ROW EXECUTE FUNCTION check_head_points_to_current();

CREATE TRIGGER trg_relation_head_current
AFTER INSERT OR UPDATE ON relation_head
FOR EACH ROW EXECUTE FUNCTION check_head_points_to_current();

CREATE TRIGGER trg_path_head_current
AFTER INSERT OR UPDATE ON learning_path_head
FOR EACH ROW EXECUTE FUNCTION check_head_points_to_current();
