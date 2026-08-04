-- ============================================================
-- 0014 — EL CONCEPTO DEJA DE PERTENECER A UN DOMINIO
--
-- Hasta aqui `concept.domain_id` era NOT NULL y la unicidad era (domain_id,
-- slug). Eso obligaba a duplicar TCP para poder usarlo desde ciberseguridad, y
-- la 0012 solo suavizo el sintoma: permitio que una arista cruzara, pero dejo
-- dos "tcp" posibles y el principio 1 dependiendo de la disciplina editorial.
--
-- La frontera nueva es:
--
--   Los dominios contienen rutas. Las rutas usan conceptos.
--   Los conceptos no pertenecen a ningun dominio.
--
-- Un dominio sigue existiendo, pero como AGRUPADOR EDITORIAL de rutas, no como
-- contenedor de conocimiento. `learning_path.domain_id` se conserva intacto.
--
-- Lo que se lleva por delante, y no es opcional:
--
--  1. `concept_kind.domain_id` — el trigger check_concept_kind_domain comparaba
--     el dominio de la clasificacion con el del concepto. Sin dominio en el
--     concepto no hay nada que comparar, y una clasificacion "propia de cs"
--     seria inaplicable por construccion. Todas pasan a ser del motor.
--  2. `relation_type.domain_id` — igual. Un tipo propio de un dominio solo tenia
--     sentido mientras una arista viviera dentro de un dominio; ahora toda arista
--     une dos conceptos globales. Con ello se retira tambien la regla que la 0012
--     habia puesto en pie ("si cruza, el tipo debe ser generico"): ya no hay
--     cruce que detectar porque no hay frontera que cruzar.
--  3. `graph_event.domain_id` — el log era por dominio y `event_seq` denso dentro
--     de cada uno. Un merge de concepto ya no tiene dominio al que anotarse, asi
--     que la secuencia pasa a ser global. Con ella desaparece el reparto de la
--     0012, que anotaba una fila por dominio afectado.
--
-- El precio, asumido: los merges dejan de serializarse por dominio y pasan a
-- serializarse globalmente (ver engine/locks.ts, que cambia el lock de fila de
-- `domain` por un advisory lock). A la escala del proyecto no es un cuello de
-- botella; el sitio donde arreglarlo sigue siendo ese fichero.
--
-- REVERSIBILIDAD. Esta migracion es destructiva en un sentido concreto: la
-- pertenencia de cada concepto a su dominio se pierde. Antes de borrarla se
-- guarda en `concept_domain_legacy`, que NO se elimina — es el unico registro de
-- que "tcp" nacio en "cs", y es lo que haria falta para dar marcha atras o para
-- construir mas adelante una pertenencia multiple de verdad.
-- ============================================================

-- ============================================
-- 0. GUARDAS — se aborta antes de tocar nada
-- ============================================
--
-- La unicidad global del slug no se puede imponer si dos dominios tienen un
-- concepto homonimo: son dos filas distintas que reclaman la misma identidad, y
-- decidir cual sobrevive (o si son el mismo concepto) es una decision editorial
-- que una migracion no debe tomar sola. Se aborta con la lista.
DO $$
DECLARE clashes TEXT;
BEGIN
    SELECT string_agg(slug || ' (' || codes || ')', ', ')
      INTO clashes
      FROM (
        SELECT c.slug AS slug, string_agg(d.code, '/' ORDER BY d.code) AS codes
          FROM concept c
          JOIN domain d ON d.id = c.domain_id
         GROUP BY c.slug
        HAVING count(*) > 1
      ) AS dupes;

    IF clashes IS NOT NULL THEN
        RAISE EXCEPTION
            'Hay conceptos homonimos en dominios distintos: %. '
            'Fusionalos o renombralos antes de aplicar 0014: el slug pasa a ser '
            'identidad global y esta migracion no elige por ti cual sobrevive.',
            clashes;
    END IF;
END $$;

-- Mismo razonamiento para el catalogo: si dos dominios declararon el mismo
-- codigo de clasificacion (o uno choca con una generica), al quedarse todas sin
-- dueno se pisarian entre si.
DO $$
DECLARE clashes TEXT;
BEGIN
    SELECT string_agg(code, ', ') INTO clashes
      FROM (SELECT code FROM concept_kind GROUP BY code HAVING count(*) > 1) AS d;
    IF clashes IS NOT NULL THEN
        RAISE EXCEPTION
            'Codigos de concept_kind repetidos entre dominios: %. '
            'Unifica o renombra antes de aplicar 0014.', clashes;
    END IF;

    SELECT string_agg(code, ', ') INTO clashes
      FROM (SELECT code FROM relation_type GROUP BY code HAVING count(*) > 1) AS d;
    IF clashes IS NOT NULL THEN
        RAISE EXCEPTION
            'Codigos de relation_type repetidos entre dominios: %. '
            'Unifica o renombra antes de aplicar 0014.', clashes;
    END IF;
END $$;

-- ============================================
-- 1. MEMORIA DE LO QUE SE BORRA
-- ============================================
--
-- No es una tabla de compatibilidad ni la lee nadie en caliente: es el registro
-- de una pertenencia que existio. Sin esto, "de que dominio salio cada concepto"
-- se pierde para siempre en el momento del ALTER.
CREATE TABLE concept_domain_legacy (
    concept_id  UUID PRIMARY KEY REFERENCES concept(id),
    domain_id   UUID NOT NULL REFERENCES domain(id),
    slug        TEXT NOT NULL,
    migrated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE concept_domain_legacy IS
    'Dominio al que pertenecia cada concepto antes de la migracion 0014. '
    'Historico: no se consulta en tiempo de ejecucion.';

INSERT INTO concept_domain_legacy (concept_id, domain_id, slug)
SELECT id, domain_id, slug FROM concept;

-- ============================================
-- 2. EL CONCEPTO SE HACE GLOBAL
-- ============================================
ALTER TABLE concept DROP CONSTRAINT concept_domain_id_slug_key;
ALTER TABLE concept DROP COLUMN domain_id;
ALTER TABLE concept ADD CONSTRAINT concept_slug_key UNIQUE (slug);

COMMENT ON COLUMN concept.slug IS
    'Identidad publica y global del concepto (#/conceptos/tcp). Fija de por vida.';

-- ============================================
-- 3. CLASIFICACIONES: TODAS DEL MOTOR
-- ============================================
DROP TRIGGER trg_concept_kind_domain ON concept_version;
DROP FUNCTION check_concept_kind_domain();

-- Los dos indices parciales mencionan domain_id (uno en las columnas, otro en el
-- predicado), asi que caen solos con la columna.
ALTER TABLE concept_kind DROP COLUMN domain_id;
ALTER TABLE concept_kind ADD CONSTRAINT concept_kind_code_key UNIQUE (code);

-- ============================================
-- 4. TIPOS DE RELACION: TODOS DEL MOTOR
-- ============================================
--
-- Aqui muere tambien la regla de la 0012. Merece decirse en voz alta: aquella
-- migracion permitio cruzar dominios a cambio de exigir vocabulario generico.
-- Con conceptos globales no hay dos lados, asi que la exigencia se queda sin
-- objeto — no se relaja, se vuelve inexpresable.
DROP TRIGGER trg_relation_domain ON relation_version;
DROP FUNCTION check_relation_domain();

ALTER TABLE relation_type DROP COLUMN domain_id;
ALTER TABLE relation_type ADD CONSTRAINT relation_type_code_key UNIQUE (code);

-- ============================================
-- 5. EL LOG DEL GRAFO PASA A SER GLOBAL
-- ============================================
--
-- La 0012 escribia una fila por dominio afectado para que cada dominio pudiera
-- reconstruirse desde su propio log. Sin domain_id esas filas son duplicados
-- exactos del mismo hecho, asi que se colapsan a una.
DELETE FROM graph_event ge
 WHERE EXISTS (
     SELECT 1 FROM graph_event keep
      WHERE keep.proposal_id  = ge.proposal_id
        AND keep.entity_type  = ge.entity_type
        AND keep.entity_id    = ge.entity_id
        AND keep.to_version_id = ge.to_version_id
        AND keep.id < ge.id
 );

ALTER TABLE graph_event DROP CONSTRAINT graph_event_domain_id_event_seq_key;
ALTER TABLE graph_event DROP COLUMN domain_id;

-- Renumerado denso y global, respetando el orden en que ocurrieron. `event_seq`
-- se conserva como desempate para que dos eventos del mismo instante no queden
-- en orden arbitrario.
WITH renumbered AS (
    SELECT id, row_number() OVER (ORDER BY occurred_at ASC, event_seq ASC) AS seq
      FROM graph_event
)
UPDATE graph_event ge
   SET event_seq = renumbered.seq
  FROM renumbered
 WHERE renumbered.id = ge.id;

ALTER TABLE graph_event ADD CONSTRAINT graph_event_event_seq_key UNIQUE (event_seq);

-- Los snapshots nunca se implementaron (no hay job que los llene), pero su
-- esquema tiene que seguir contando la misma historia que el log del que serian
-- cache. Si se quedaran por dominio, el dia que se implementen no habria forma
-- de mapear un `up_to_event_seq` global a un snapshot de un dominio.
ALTER TABLE graph_snapshot DROP CONSTRAINT graph_snapshot_domain_id_up_to_event_seq_key;
ALTER TABLE graph_snapshot DROP COLUMN domain_id;
ALTER TABLE graph_snapshot
    ADD CONSTRAINT graph_snapshot_up_to_event_seq_key UNIQUE (up_to_event_seq);

-- ============================================
-- 6. EL USO DE UN CONCEPTO DENTRO DE UNA RUTA
-- ============================================
--
-- Esta es la otra mitad del refactor, y sin ella globalizar el concepto no sirve
-- de nada: si TCP es el mismo registro en "fundamentos de redes" y en "analisis
-- de trafico", lo que cambia entre las dos lecciones tiene que poder vivir en
-- ALGUN sitio. Ese sitio es la fila de uso, no el concepto.
--
--   position  el orden dentro del bloque (antes solo habia orden entre bloques)
--   context   por que se abre ESTE concepto en ESTA ruta
--   required  si es imprescindible o se puede saltar
--
-- `role` (primary/support) se conserva tal cual: ya expresaba el rol por ruta y
-- renombrarlo a CORE/PREREQUISITE solo cambiaria el idioma de los datos.
ALTER TABLE learning_path_block_concept
    ADD COLUMN position INT NOT NULL DEFAULT 1 CHECK (position > 0),
    ADD COLUMN context  TEXT NOT NULL DEFAULT '' CHECK (length(context) <= 600),
    ADD COLUMN required BOOLEAN NOT NULL DEFAULT true;

COMMENT ON COLUMN learning_path_block_concept.context IS
    'Por que este concepto en esta ruta. El contenido estable vive en el concepto; '
    'esto es lo unico que puede diferir entre rutas que comparten el mismo.';

-- Orden inicial: el que ya tenian de facto al leerse (primary antes que support,
-- y por nombre dentro de cada rol), para que la vista no cambie al aplicar esto.
WITH ordered AS (
    SELECT lpbc.id,
           row_number() OVER (
               PARTITION BY lpbc.learning_path_block_id
               ORDER BY lpbc.role ASC, cv.name ASC
           ) AS seq
      FROM learning_path_block_concept lpbc
      JOIN concept_head h  ON h.concept_id = lpbc.concept_id
      JOIN concept_version cv ON cv.id = h.current_version_id
)
UPDATE learning_path_block_concept lpbc
   SET position = ordered.seq
  FROM ordered
 WHERE ordered.id = lpbc.id;

ALTER TABLE learning_path_block_concept
    ADD CONSTRAINT uniq_block_concept_position
    UNIQUE (learning_path_block_id, position) DEFERRABLE INITIALLY DEFERRED;

-- `uniq_block_concept` se conserva de la 0006: impide que el mismo concepto
-- aparezca dos veces en un bloque, que no afirma nada. Sigue valiendo.
