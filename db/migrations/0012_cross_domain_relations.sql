-- ============================================================
-- 0012 — RELACIONES ENTRE DOMINIOS
--
-- Hasta aqui una arista no podia cruzar dominios: check_relation_domain exigia
-- que origen y destino tuvieran el mismo domain_id. Eso convertia cada dominio
-- en un grafo incomunicado, y obligaba a duplicar un concepto (dos "tcp", uno
-- por dominio) para poder decir algo sobre el desde otro sitio.
--
-- A partir de aqui el cruce esta permitido, con UNA condicion nueva que ocupa
-- el sitio de la que se retira:
--
--   Si los extremos pertenecen a dominios distintos, el tipo de relacion tiene
--   que ser GENERICO (relation_type.domain_id IS NULL).
--
-- El motivo es que un tipo propio de un dominio no significa nada fuera de el:
-- si "cs" declarase un tipo "compila_a", usarlo entre un concepto de "cs" y uno
-- de "math" seria afirmar algo en un vocabulario que el segundo dominio no ha
-- aceptado. Los tipos genericos (requires, uses, implements...) son del motor y
-- valen en cualquier parte, que es justo lo que hace falta para tender puentes.
--
-- Lo que esta migracion NO arregla, y queda como hueco conocido: la unicidad de
-- slug sigue siendo (domain_id, slug), asi que "cs/tcp" y "sec/tcp" pueden
-- coexistir como dos conceptos distintos. Sin jerarquia no hay un ambito en el
-- que imponer unicidad global, y por eso el principio 1 pasa a depender de la
-- disciplina editorial en vez de un indice. Esta anotado en CLAUDE.md.
-- ============================================================

CREATE OR REPLACE FUNCTION check_relation_domain() RETURNS trigger AS $$
DECLARE
    src_domain  UUID;
    tgt_domain  UUID;
    type_domain UUID;
BEGIN
    SELECT domain_id INTO src_domain  FROM concept       WHERE id = NEW.source_concept_id;
    SELECT domain_id INTO tgt_domain  FROM concept       WHERE id = NEW.target_concept_id;
    SELECT domain_id INTO type_domain FROM relation_type WHERE id = NEW.relation_type_id;

    IF src_domain IS DISTINCT FROM tgt_domain THEN
        -- Arista entre dominios: solo con vocabulario del motor.
        IF type_domain IS NOT NULL THEN
            RAISE EXCEPTION
                'una relacion entre dominios distintos debe usar un tipo generico, '
                'no uno propio de un dominio';
        END IF;
    ELSE
        -- Arista interna: se conserva la regla de siempre.
        IF type_domain IS NOT NULL AND type_domain <> src_domain THEN
            RAISE EXCEPTION 'relation_type no pertenece al dominio de los conceptos';
        END IF;
    END IF;

    RETURN NEW;
END $$ LANGUAGE plpgsql;

-- El trigger trg_relation_domain de 0001 sigue apuntando a esta funcion; al
-- reemplazarla con CREATE OR REPLACE no hace falta recrearlo.
