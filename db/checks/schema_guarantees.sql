-- ============================================================
-- GARANTIAS DEL ESQUEMA
--
-- Comprueba que las restricciones del DDL de verdad saltan. No es un test de
-- la aplicacion: verifica que la ultima linea de defensa esta viva, para que
-- tocar 0001_init.sql y romper un trigger o un indice no pase inadvertido.
--
-- Es autosuficiente: crea sus propios datos y no depende del seed. Todo corre
-- dentro de una transaccion que se deshace, asi que no deja rastro.
--
-- Uso: npm run db:check
-- ============================================================
BEGIN;

DO $check$
DECLARE
    dom_a       UUID;   -- dominio principal
    dom_b       UUID;   -- dominio ajeno, para las pruebas de coherencia
    author      UUID;
    reviewer    UUID;
    kind_a      UUID;   -- clasificacion de dom_a
    kind_b      UUID;   -- clasificacion de dom_b
    type_a      UUID;   -- tipo de relacion de dom_a
    type_b      UUID;   -- tipo de relacion de dom_b
    type_c      UUID;   -- tipo generico, para la prueba de inversa
    c_one       UUID;
    c_two       UUID;
    c_foreign   UUID;   -- concepto de dom_b
    v_one       UUID;
    v_two       UUID;
    rel_one     UUID;
    rel_two     UUID;
    rv_one      UUID;
    src_id      UUID;
    prop_id     UUID;
    tmp         UUID;
    passed      INT := 0;
    failed      INT := 0;

    PROCEDURE_UNUSED TEXT;  -- (sin uso; el bloque declara todo por claridad)
BEGIN
    -- ---------- montaje ----------
    INSERT INTO domain (code, name) VALUES ('chk_a', 'Comprobacion A') RETURNING id INTO dom_a;
    INSERT INTO domain (code, name) VALUES ('chk_b', 'Comprobacion B') RETURNING id INTO dom_b;

    INSERT INTO app_user (username, email, role)
        VALUES ('chk_autor', 'chk_autor@check.local', 'contributor') RETURNING id INTO author;
    INSERT INTO app_user (username, email, role)
        VALUES ('chk_revisor', 'chk_revisor@check.local', 'reviewer') RETURNING id INTO reviewer;

    INSERT INTO concept_kind (domain_id, code, label)
        VALUES (dom_a, 'chk_kind_a', 'Kind A') RETURNING id INTO kind_a;
    INSERT INTO concept_kind (domain_id, code, label)
        VALUES (dom_b, 'chk_kind_b', 'Kind B') RETURNING id INTO kind_b;

    INSERT INTO relation_type (domain_id, code, label)
        VALUES (dom_a, 'chk_rel_a', 'Rel A') RETURNING id INTO type_a;
    INSERT INTO relation_type (domain_id, code, label)
        VALUES (dom_b, 'chk_rel_b', 'Rel B') RETURNING id INTO type_b;
    INSERT INTO relation_type (domain_id, code, label)
        VALUES (NULL, 'chk_rel_generic', 'Rel generica') RETURNING id INTO type_c;

    INSERT INTO source (title, url, source_type)
        VALUES ('Fuente de comprobacion', 'https://example.test/chk', 'other') RETURNING id INTO src_id;

    -- dos conceptos publicados en dom_a y uno en dom_b
    INSERT INTO concept (domain_id, slug) VALUES (dom_a, 'chk-uno') RETURNING id INTO c_one;
    INSERT INTO concept (domain_id, slug) VALUES (dom_a, 'chk-dos') RETURNING id INTO c_two;
    INSERT INTO concept (domain_id, slug) VALUES (dom_b, 'chk-ajeno') RETURNING id INTO c_foreign;

    INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_one, 1, kind_a, 'Uno', 'published', author) RETURNING id INTO v_one;
    INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_two, 1, kind_a, 'Dos', 'published', author) RETURNING id INTO v_two;
    INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_foreign, 1, kind_b, 'Ajeno', 'published', author);

    INSERT INTO concept_head (concept_id, current_version_id) VALUES (c_one, v_one);
    INSERT INTO concept_head (concept_id, current_version_id) VALUES (c_two, v_two);

    -- una relacion publicada de la que partir
    INSERT INTO relation DEFAULT VALUES RETURNING id INTO rel_one;
    INSERT INTO relation_version
        (relation_id, version_num, source_concept_id, target_concept_id,
         relation_type_id, status, created_by)
        VALUES (rel_one, 1, c_one, c_two, type_a, 'published', author) RETURNING id INTO rv_one;
    INSERT INTO relation_head (relation_id, current_version_id) VALUES (rel_one, rv_one);

    INSERT INTO proposal (author_id, kind, payload, target_concept_id, status)
        VALUES (author, 'create_concept', '{}'::jsonb, c_one, 'merged') RETURNING id INTO prop_id;

    -- ---------- comprobaciones ----------

    -- 1. relacion entre dominios distintos -> trigger check_relation_domain
    BEGIN
        INSERT INTO relation DEFAULT VALUES RETURNING id INTO rel_two;
        INSERT INTO relation_version
            (relation_id, version_num, source_concept_id, target_concept_id,
             relation_type_id, status, created_by)
        VALUES (rel_two, 1, c_one, c_foreign, type_a, 'draft', author);
        RAISE WARNING 'FALLO 1: se acepto una relacion entre dominios distintos';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  1  relacion cross-dominio rechazada';
        passed := passed + 1;
    END;

    -- 2. relation_type de otro dominio -> trigger check_relation_domain
    BEGIN
        INSERT INTO relation DEFAULT VALUES RETURNING id INTO rel_two;
        INSERT INTO relation_version
            (relation_id, version_num, source_concept_id, target_concept_id,
             relation_type_id, status, created_by)
        VALUES (rel_two, 1, c_one, c_two, type_b, 'draft', author);
        RAISE WARNING 'FALLO 2: se acepto un relation_type de otro dominio';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  2  relation_type de otro dominio rechazado';
        passed := passed + 1;
    END;

    -- 3. concept_kind de otro dominio -> trigger check_concept_kind_domain
    BEGIN
        INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_one, 99, kind_b, 'Uno', 'draft', author);
        RAISE WARNING 'FALLO 3: se acepto un concept_kind de otro dominio';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  3  concept_kind de otro dominio rechazado';
        passed := passed + 1;
    END;

    -- 4. (source, target, tipo) ya publicado -> uniq_published_relation
    BEGIN
        INSERT INTO relation DEFAULT VALUES RETURNING id INTO rel_two;
        INSERT INTO relation_version
            (relation_id, version_num, source_concept_id, target_concept_id,
             relation_type_id, status, created_by)
        VALUES (rel_two, 1, c_one, c_two, type_a, 'published', author);
        RAISE WARNING 'FALLO 4: se acepto una relacion publicada duplicada';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  4  relacion publicada duplicada rechazada';
        passed := passed + 1;
    END;

    -- 4b. el mismo trio en borrador SI se permite: el indice es parcial
    BEGIN
        INSERT INTO relation DEFAULT VALUES RETURNING id INTO rel_two;
        INSERT INTO relation_version
            (relation_id, version_num, source_concept_id, target_concept_id,
             relation_type_id, status, created_by)
        VALUES (rel_two, 1, c_one, c_two, type_a, 'draft', author);
        RAISE NOTICE 'OK  4b el mismo trio en borrador se permite (indice parcial)';
        passed := passed + 1;
    EXCEPTION WHEN others THEN
        RAISE WARNING 'FALLO 4b: el indice parcial bloquea tambien los borradores: %', SQLERRM;
        failed := failed + 1;
    END;

    -- 5. auto-relacion -> CHECK (source_concept_id <> target_concept_id)
    BEGIN
        INSERT INTO relation DEFAULT VALUES RETURNING id INTO rel_two;
        INSERT INTO relation_version
            (relation_id, version_num, source_concept_id, target_concept_id,
             relation_type_id, status, created_by)
        VALUES (rel_two, 1, c_one, c_one, type_a, 'draft', author);
        RAISE WARNING 'FALLO 5: se acepto una auto-relacion';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  5  auto-relacion rechazada';
        passed := passed + 1;
    END;

    -- 6. publicar sin clasificacion -> CHECK (status <> 'published' OR kind_id IS NOT NULL)
    BEGIN
        INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_one, 98, NULL, 'Uno', 'published', author);
        RAISE WARNING 'FALLO 6: se publico una version sin concept_kind';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  6  publicar sin clasificacion rechazado';
        passed := passed + 1;
    END;

    -- 7. concept_head apuntando a la version de OTRO concepto -> FK compuesta
    BEGIN
        UPDATE concept_head SET current_version_id = v_two WHERE concept_id = c_one;
        RAISE WARNING 'FALLO 7: concept_head acepto la version de otro concepto';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  7  concept_head cruzado rechazado';
        passed := passed + 1;
    END;

    -- 8. relation_head apuntando a la version de OTRA relacion -> FK compuesta
    BEGIN
        INSERT INTO relation DEFAULT VALUES RETURNING id INTO rel_two;
        UPDATE relation_head SET relation_id = rel_two WHERE relation_id = rel_one;
        RAISE WARNING 'FALLO 8: relation_head acepto la version de otra relacion';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  8  relation_head cruzado rechazado';
        passed := passed + 1;
    END;

    -- 9. inversa no mutua -> trigger check_inverse_consistency
    BEGIN
        UPDATE relation_type SET inverse_type_id = type_c WHERE id = type_a;
        UPDATE relation_type SET inverse_type_id = type_a WHERE id = type_c;
        -- type_c ya apunta a type_a; que type_b lo reclame debe fallar
        UPDATE relation_type SET inverse_type_id = type_c WHERE id = type_b;
        RAISE WARNING 'FALLO 9: se acepto una inversa no mutua';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  9  inversa inconsistente rechazada';
        passed := passed + 1;
    END;

    -- 10. evidencia atada a dos versiones a la vez -> CHECK de exclusividad
    BEGIN
        INSERT INTO evidence (source_id, concept_version_id, relation_version_id)
        VALUES (src_id, v_one, rv_one);
        RAISE WARNING 'FALLO 10: la evidencia acepto dos versiones a la vez';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 10  evidencia con doble destino rechazada';
        passed := passed + 1;
    END;

    -- 10b. evidencia sin ningun destino -> mismo CHECK
    BEGIN
        INSERT INTO evidence (source_id, concept_version_id, relation_version_id)
        VALUES (src_id, NULL, NULL);
        RAISE WARNING 'FALLO 10b: la evidencia acepto no respaldar nada';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 10b evidencia sin destino rechazada';
        passed := passed + 1;
    END;

    -- 11. event_seq repetido dentro del dominio -> UNIQUE (domain_id, event_seq)
    BEGIN
        INSERT INTO graph_event
            (domain_id, event_seq, proposal_id, entity_type, entity_id, to_version_id)
        VALUES (dom_a, 1, prop_id, 'concept', c_one, v_one);
        INSERT INTO graph_event
            (domain_id, event_seq, proposal_id, entity_type, entity_id, to_version_id)
        VALUES (dom_a, 1, prop_id, 'concept', c_two, v_two);
        RAISE WARNING 'FALLO 11: se acepto un event_seq repetido en el dominio';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 11  event_seq duplicado rechazado';
        passed := passed + 1;
    END;

    -- 12. slug repetido en el mismo dominio -> UNIQUE (domain_id, slug)
    BEGIN
        INSERT INTO concept (domain_id, slug) VALUES (dom_a, 'chk-uno');
        RAISE WARNING 'FALLO 12: se acepto un slug repetido en el dominio';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 12  slug duplicado rechazado';
        passed := passed + 1;
    END;

    -- 12b. el mismo slug en otro dominio SI se permite
    BEGIN
        INSERT INTO concept (domain_id, slug) VALUES (dom_b, 'chk-uno');
        RAISE NOTICE 'OK 12b el mismo slug en otro dominio se permite';
        passed := passed + 1;
    EXCEPTION WHEN others THEN
        RAISE WARNING 'FALLO 12b: el slug se comporta como global: %', SQLERRM;
        failed := failed + 1;
    END;

    -- 13. propuesta de concepto con target de relacion -> CHECK de coherencia
    BEGIN
        INSERT INTO proposal (author_id, kind, payload, target_relation_id, status)
        VALUES (author, 'create_concept', '{}'::jsonb, rel_one, 'open');
        RAISE WARNING 'FALLO 13: una propuesta de concepto acepto un target de relacion';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 13  target incoherente con el tipo de propuesta rechazado';
        passed := passed + 1;
    END;

    -- 14. dos revisiones del mismo revisor -> UNIQUE (proposal_id, reviewer_id)
    BEGIN
        INSERT INTO review (proposal_id, reviewer_id, decision)
        VALUES (prop_id, reviewer, 'approve');
        INSERT INTO review (proposal_id, reviewer_id, decision)
        VALUES (prop_id, reviewer, 'reject');
        RAISE WARNING 'FALLO 14: se aceptaron dos revisiones del mismo revisor';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 14  segunda revision del mismo revisor rechazada';
        passed := passed + 1;
    END;

    -- 15. version_num duplicado para el mismo concepto -> UNIQUE (concept_id, version_num)
    BEGIN
        INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_one, 1, kind_a, 'Uno otra vez', 'draft', author);
        RAISE WARNING 'FALLO 15: se acepto un version_num repetido';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 15  version_num duplicado rechazado';
        passed := passed + 1;
    END;

    -- 16. version_num cero o negativo -> CHECK (version_num > 0)
    BEGIN
        INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_two, 0, kind_a, 'Cero', 'draft', author);
        RAISE WARNING 'FALLO 16: se acepto version_num = 0';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 16  version_num no positivo rechazado';
        passed := passed + 1;
    END;

    -- 17. dos versiones publicadas del mismo concepto -> uniq_published_concept_version
    BEGIN
        INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_one, 50, kind_a, 'Uno bis', 'published', author);
        RAISE WARNING 'FALLO 17: se aceptaron dos versiones publicadas del mismo concepto';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 17  segunda version publicada del mismo concepto rechazada';
        passed := passed + 1;
    END;

    -- 18. dos versiones publicadas de la misma relacion -> uniq_published_relation_version
    BEGIN
        INSERT INTO relation_version
            (relation_id, version_num, source_concept_id, target_concept_id,
             relation_type_id, status, created_by)
        VALUES (rel_one, 50, c_two, c_one, type_a, 'published', author);
        RAISE WARNING 'FALLO 18: se aceptaron dos versiones publicadas de la misma relacion';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 18  segunda version publicada de la misma relacion rechazada';
        passed := passed + 1;
    END;

    -- 19. el head no puede apuntar a una version superseded -> trigger
    BEGIN
        UPDATE concept_version SET status = 'superseded' WHERE id = v_one;
        INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_one, 51, kind_a, 'Uno v51', 'published', author) RETURNING id INTO tmp;
        UPDATE concept_head SET current_version_id = v_one WHERE concept_id = c_one;
        RAISE WARNING 'FALLO 19: el head acepto apuntar a una version superseded';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 19  head apuntando a superseded rechazado';
        passed := passed + 1;
    END;

    -- 20. superseder la version vigente SI libera el trio de la relacion
    BEGIN
        UPDATE relation_version SET status = 'superseded' WHERE id = rv_one;
        INSERT INTO relation DEFAULT VALUES RETURNING id INTO rel_two;
        INSERT INTO relation_version
            (relation_id, version_num, source_concept_id, target_concept_id,
             relation_type_id, status, created_by)
        VALUES (rel_two, 1, c_one, c_two, type_a, 'published', author);
        RAISE NOTICE 'OK 20  al superseder, el trio queda libre para volver a afirmarse';
        passed := passed + 1;
    EXCEPTION WHEN others THEN
        RAISE WARNING 'FALLO 20: superseder no libera el trio: %', SQLERRM;
        failed := failed + 1;
    END;

    -- 21. publicar una version superseded sin clasificacion -> CHECK ampliado
    BEGIN
        INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_two, 52, NULL, 'Sin kind', 'superseded', author);
        RAISE WARNING 'FALLO 21: se acepto una version superseded sin clasificacion';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 21  version superseded sin clasificacion rechazada';
        passed := passed + 1;
    END;

    -- 22. estado inventado -> CHECK de estados
    BEGIN
        INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_two, 53, kind_a, 'Estado raro', 'archivado', author);
        RAISE WARNING 'FALLO 22: se acepto un estado que no existe';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 22  estado no permitido rechazado';
        passed := passed + 1;
    END;

    RAISE NOTICE '';
    IF failed > 0 THEN
        RAISE EXCEPTION '% de % garantias del esquema NO saltaron', failed, passed + failed;
    END IF;
    RAISE NOTICE '=== %/% garantias del esquema comprobadas ===', passed, passed + failed;
END $check$;

ROLLBACK;
