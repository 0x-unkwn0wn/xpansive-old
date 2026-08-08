-- ============================================================
-- 0028 — SEMANTICA DE LOS TIPOS DE RELACION
--
-- El grafo ya afirmaba cosas suficientes para derivar prerrequisitos,
-- dependencias, afinidad o centralidad. Lo que no habia era **un sitio unico
-- donde constara que significa cada tipo**, y sin eso cada consumidor (la ficha,
-- el mapa, un recorrido) tendria que decidir por su cuenta si "requires" es una
-- dependencia y "hosts" la misma dependencia al reves. Tres copias de ese
-- criterio son tres formas de que discrepen.
--
-- Se guarda en la fila del tipo y no en codigo por dos razones:
--
--  1. **El motor no debe conocer el vocabulario.** Una constante
--     `{ requires: "dependency" }` en `engine/` seria exactamente lo que el
--     principio 9 prohibe: el motor sabiendo que existe "requires". Leyendolo de
--     una columna, el motor sabe que un tipo tiene grupo y direccion, no cuales.
--  2. **No es calculable.** El resto de lo que se anade en esta fase se deriva
--     del grafo y por eso no se persiste. Esto no: que "encapsulated_by" ordene
--     el aprendizaje es una decision editorial sobre el vocabulario, y el unico
--     sitio donde puede vivir es el vocabulario.
--
-- Las siete columnas son las que consume el analisis, ni una mas:
--
--   semantic_group      como se AGRUPA en la interfaz (arquitectura, dependencia,
--                       efecto, comparacion, sucesion, equivalencia)
--   semantic_direction  hacia donde apunta la PROFUNDIDAD, no la arista:
--                         forward  = el origen se apoya en el destino
--                         backward = el destino se apoya en el origen (inversas)
--                         peer     = ninguno es mas fundamental (simetricos)
--                         neutral  = la nocion no aplica
--   traversal_weight    cuanto pesa al medir distancia y afinidad (0 < w <= 1)
--   in_dependencies     afirma una dependencia tecnica/estructural
--   in_learning         debe ordenar el aprendizaje (prerrequisitos y progresion)
--   in_similarity       cuenta al medir afinidad entre conceptos
--   display_priority    orden de importancia visual (menor = antes)
--
-- `semantic_direction` es la pieza que evita el bug obvio de todo esto: solo se
-- materializa una direccion de cada par (nunca hay instancias de `required_by`),
-- asi que recorrer dependencias exige seguir las `forward` hacia adelante Y las
-- `backward` hacia atras. Sin la columna habria que adivinarlo por el sufijo del
-- codigo, que es adivinar.
--
-- Los valores por defecto son los prudentes: un tipo nuevo no participa en
-- dependencias ni en aprendizaje hasta que alguien lo declare. Asi, declarar un
-- tipo no cambia en silencio los prerrequisitos de nada.
-- ============================================================

ALTER TABLE relation_type
    ADD COLUMN semantic_group TEXT NOT NULL DEFAULT 'other'
        CHECK (semantic_group IN (
            'architecture', 'dependency', 'effect',
            'comparison', 'sequence', 'equivalence', 'other'
        )),
    ADD COLUMN semantic_direction TEXT NOT NULL DEFAULT 'neutral'
        CHECK (semantic_direction IN ('forward', 'backward', 'peer', 'neutral')),
    ADD COLUMN traversal_weight REAL NOT NULL DEFAULT 0.5
        CHECK (traversal_weight > 0 AND traversal_weight <= 1),
    ADD COLUMN in_dependencies BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN in_learning BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN in_similarity BOOLEAN NOT NULL DEFAULT true,
    ADD COLUMN display_priority INT NOT NULL DEFAULT 50
        CHECK (display_priority > 0);

-- ============================================
-- 1. Un tipo simetrico no puede tener direccion
-- ============================================
--
-- "compares_with forward" seria una contradiccion: si la afirmacion se lee igual
-- en los dos sentidos, ninguno de los extremos es el fundamento del otro. La base
-- lo impide porque el recorrido de dependencias se apoya en ello.
ALTER TABLE relation_type
    ADD CONSTRAINT relation_type_symmetric_is_peer
    CHECK (NOT is_symmetric OR semantic_direction IN ('peer', 'neutral'));

-- ============================================
-- 2. Semantica del vocabulario existente
-- ============================================
--
-- Es un backfill de datos, no de esquema: estos diecinueve tipos estan en todas
-- las bases desde el primer seed y la columna nueva tiene que decir de ellos lo
-- que ya significaban. Un UPDATE por grupo, con los codigos escritos aqui una
-- sola vez en todo el proyecto.
--
-- Direccion: "docker runs_on kernel" pone al kernel debajo, asi que runs_on es
-- forward; "kernel hosts docker" dice lo mismo del reves y es backward.

-- Dependencias estrictas y de uso.
UPDATE relation_type SET
    semantic_group = 'dependency', semantic_direction = 'forward',
    traversal_weight = 1.0, in_dependencies = true, in_learning = true,
    display_priority = 10
WHERE code = 'requires';

UPDATE relation_type SET
    semantic_group = 'dependency', semantic_direction = 'backward',
    traversal_weight = 1.0, in_dependencies = true, in_learning = true,
    display_priority = 15
WHERE code = 'required_by';

UPDATE relation_type SET
    semantic_group = 'dependency', semantic_direction = 'forward',
    traversal_weight = 0.8, in_dependencies = true, in_learning = true,
    display_priority = 20
WHERE code = 'uses';

UPDATE relation_type SET
    semantic_group = 'dependency', semantic_direction = 'forward',
    traversal_weight = 0.9, in_dependencies = true, in_learning = true,
    display_priority = 25
WHERE code = 'runs_on';

UPDATE relation_type SET
    semantic_group = 'dependency', semantic_direction = 'backward',
    traversal_weight = 0.9, in_dependencies = true, in_learning = true,
    display_priority = 30
WHERE code = 'hosts';

-- Arquitectura: de que esta hecho y que interfaz cumple.
UPDATE relation_type SET
    semantic_group = 'architecture', semantic_direction = 'forward',
    traversal_weight = 0.9, in_dependencies = true, in_learning = true,
    display_priority = 12
WHERE code = 'part_of';

UPDATE relation_type SET
    semantic_group = 'architecture', semantic_direction = 'forward',
    traversal_weight = 0.8, in_dependencies = true, in_learning = true,
    display_priority = 18
WHERE code = 'implements';

-- Encapsulacion: ordena el aprendizaje (para entender TCP conviene saber que
-- transporta), pero no es una dependencia tecnica — TCP no deja de funcionar si
-- nadie lo encapsula.
UPDATE relation_type SET
    semantic_group = 'architecture', semantic_direction = 'backward',
    traversal_weight = 0.6, in_learning = true, display_priority = 35
WHERE code = 'encapsulates';

UPDATE relation_type SET
    semantic_group = 'architecture', semantic_direction = 'forward',
    traversal_weight = 0.6, in_learning = true, display_priority = 36
WHERE code = 'encapsulated_by';

UPDATE relation_type SET
    semantic_group = 'architecture', semantic_direction = 'backward',
    traversal_weight = 0.5, display_priority = 40
WHERE code = 'exposes';

UPDATE relation_type SET
    semantic_group = 'architecture', semantic_direction = 'forward',
    traversal_weight = 0.5, display_priority = 41
WHERE code = 'exposed_by';

-- Efectos y responsabilidades: que sale de esto y que protege.
UPDATE relation_type SET
    semantic_group = 'effect', semantic_direction = 'backward',
    traversal_weight = 0.4, display_priority = 45
WHERE code = 'produces';

UPDATE relation_type SET
    semantic_group = 'effect', semantic_direction = 'forward',
    traversal_weight = 0.4, display_priority = 46
WHERE code = 'produced_by';

UPDATE relation_type SET
    semantic_group = 'effect', semantic_direction = 'backward',
    traversal_weight = 0.4, display_priority = 50
WHERE code = 'secures';

UPDATE relation_type SET
    semantic_group = 'effect', semantic_direction = 'forward',
    traversal_weight = 0.4, display_priority = 51
WHERE code = 'secured_by';

-- Comparaciones: no ordenan nada, solo sitúan.
UPDATE relation_type SET
    semantic_group = 'comparison', semantic_direction = 'peer',
    traversal_weight = 0.3, display_priority = 60
WHERE code IN ('alternative_to', 'compares_with');

-- Sucesion de estandares: ordena el aprendizaje sin ser dependencia.
UPDATE relation_type SET
    semantic_group = 'sequence', semantic_direction = 'forward',
    traversal_weight = 0.5, in_learning = true, display_priority = 55
WHERE code = 'succeeds';

UPDATE relation_type SET
    semantic_group = 'sequence', semantic_direction = 'backward',
    traversal_weight = 0.5, in_learning = true, display_priority = 56
WHERE code = 'preceded_by';

-- ============================================
-- 3. equivalent_to: la equivalencia que faltaba
-- ============================================
--
-- `concept_version.aliases` ya cubre los nombres alternativos de UN concepto
-- ("NIC" y "Network Interface Card" son el mismo registro), y ahi se queda: un
-- alias no es otro concepto. Lo que no habia forma de afirmar es que DOS fichas
-- distintas nombran practicamente lo mismo, y eso no es ni "es alternativa a"
-- (que compara dos cosas distintas entre las que se elige) ni "se compara con"
-- (que las contrasta). Es una tercera afirmacion y necesita su propio tipo.
--
-- Es editorial y explicita a proposito: NADIE la deduce. Dos conceptos con
-- vecinos identicos siguen siendo dos conceptos hasta que una persona firme que
-- son lo mismo, y esa firma pasa por el flujo de propuestas como cualquier otra
-- arista. Se declara aqui y no solo en el seed porque las bases ya sembradas
-- tambien la necesitan; el `ON CONFLICT` la deja idempotente para las nuevas.
--
-- Simetrica y con ciclos permitidos, como corresponde: si A equivale a B, B
-- equivale a A, y no hay ciclo ilegal que detectar en una identidad.
INSERT INTO relation_type (
    code, label, is_symmetric, is_transitive, allow_cycles, cardinality,
    semantic_group, semantic_direction, traversal_weight,
    in_dependencies, in_learning, in_similarity, display_priority
) VALUES (
    'equivalent_to', 'Es equivalente a', true, true, true, 'many-to-many',
    'equivalence', 'peer', 0.2,
    false, false, false, 5
)
ON CONFLICT (code) DO NOTHING;

-- ============================================
-- 4. Indices del recorrido
-- ============================================
--
-- `uniq_published_relation (source, target, type) WHERE published` ya sirve para
-- buscar las aristas que SALEN de un concepto, porque source es su prefijo. Las
-- que ENTRAN no tenian indice, y la mitad del analisis nuevo va en esa direccion:
-- dependientes, "que puedes aprender despues", el grado de entrada. Sin esto cada
-- consulta inversa es un recorrido secuencial de relation_version completo,
-- historia incluida.
CREATE INDEX idx_relation_version_published_target
    ON relation_version (target_concept_id, relation_type_id)
    WHERE status = 'published';

-- Un concepto sabe en que bloques se usa. Existia el indice contrario
-- (bloque -> conceptos, `idx_learning_path_block_concept_lookup`), que es el que
-- necesita pintar una ruta; este es el que necesita una ficha para contar en
-- cuantas rutas aparece.
CREATE INDEX idx_learning_path_block_concept_by_concept
    ON learning_path_block_concept (concept_id);
