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
    dom_a       UUID;   -- dominio, solo para las rutas: ya no contiene conceptos
    author      UUID;
    reviewer    UUID;
    kind_a      UUID;
    type_a      UUID;
    type_b      UUID;
    type_c      UUID;   -- para la prueba de inversa mutua
    c_one       UUID;
    c_two       UUID;
    c_three     UUID;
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

    INSERT INTO app_user (username, email, role)
        VALUES ('chk_autor', 'chk_autor@check.local', 'contributor') RETURNING id INTO author;
    INSERT INTO app_user (username, email, role)
        VALUES ('chk_revisor', 'chk_revisor@check.local', 'reviewer') RETURNING id INTO reviewer;

    INSERT INTO concept_kind (code, label)
        VALUES ('chk_kind_a', 'Kind A') RETURNING id INTO kind_a;

    INSERT INTO relation_type (code, label)
        VALUES ('chk_rel_a', 'Rel A') RETURNING id INTO type_a;
    INSERT INTO relation_type (code, label)
        VALUES ('chk_rel_b', 'Rel B') RETURNING id INTO type_b;
    INSERT INTO relation_type (code, label)
        VALUES ('chk_rel_c', 'Rel C') RETURNING id INTO type_c;

    INSERT INTO source (title, url, source_type)
        VALUES ('Fuente de comprobacion', 'https://example.test/chk', 'other') RETURNING id INTO src_id;

    -- Tres conceptos, y ninguno pertenece a dom_a: desde la 0014 no hay columna
    -- con la que atarlos a un dominio.
    INSERT INTO concept (slug) VALUES ('chk-uno') RETURNING id INTO c_one;
    INSERT INTO concept (slug) VALUES ('chk-dos') RETURNING id INTO c_two;
    INSERT INTO concept (slug) VALUES ('chk-tres') RETURNING id INTO c_three;

    INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_one, 1, kind_a, 'Uno', 'published', author) RETURNING id INTO v_one;
    INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_two, 1, kind_a, 'Dos', 'published', author) RETURNING id INTO v_two;
    INSERT INTO concept_version (concept_id, version_num, kind_id, name, status, created_by)
        VALUES (c_three, 1, kind_a, 'Tres', 'published', author);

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

    -- Las tres primeras comprobaciones eran las de coherencia de dominio
    -- (relacion cross-dominio, relation_type ajeno, concept_kind ajeno). La 0014
    -- retiro los dos triggers que las sostenian, y con ellos el concepto de
    -- "ajeno": no hay nada que pertenezca a un dominio. En su sitio van las tres
    -- garantias que el refactor pone: identidad global de concepto, de
    -- clasificacion y de tipo.

    -- 1. slug repetido -> UNIQUE (slug), ahora GLOBAL
    BEGIN
        INSERT INTO concept (slug) VALUES ('chk-uno');
        RAISE WARNING 'FALLO 1: se acepto un slug repetido; el principio 1 no esta protegido';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  1  slug duplicado rechazado en todo el catalogo';
        passed := passed + 1;
    END;

    -- 2. codigo de clasificacion repetido -> UNIQUE (code)
    BEGIN
        INSERT INTO concept_kind (code, label) VALUES ('chk_kind_a', 'Kind A bis');
        RAISE WARNING 'FALLO 2: se acepto un concept_kind con codigo repetido';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  2  concept_kind duplicado rechazado';
        passed := passed + 1;
    END;

    -- 3. codigo de tipo de relacion repetido -> UNIQUE (code)
    BEGIN
        INSERT INTO relation_type (code, label) VALUES ('chk_rel_a', 'Rel A bis');
        RAISE WARNING 'FALLO 3: se acepto un relation_type con codigo repetido';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK  3  relation_type duplicado rechazado';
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

    -- 11. event_seq repetido -> UNIQUE (event_seq), ahora GLOBAL
    BEGIN
        INSERT INTO graph_event
            (event_seq, proposal_id, entity_type, entity_id, to_version_id)
        VALUES (1, prop_id, 'concept', c_one, v_one);
        INSERT INTO graph_event
            (event_seq, proposal_id, entity_type, entity_id, to_version_id)
        VALUES (1, prop_id, 'concept', c_two, v_two);
        RAISE WARNING 'FALLO 11: se acepto un event_seq repetido';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 11  event_seq duplicado rechazado';
        passed := passed + 1;
    END;

    -- 12. una arista une dos conceptos cualesquiera del catalogo
    --
    -- Es el reverso de la comprobacion 1 de antes: lo que entonces tenia que
    -- fallar (unir conceptos "de dominios distintos") ahora tiene que funcionar,
    -- porque ya no hay dominios que separen nada.
    BEGIN
        INSERT INTO relation DEFAULT VALUES RETURNING id INTO rel_two;
        INSERT INTO relation_version
            (relation_id, version_num, source_concept_id, target_concept_id,
             relation_type_id, status, created_by)
        VALUES (rel_two, 1, c_two, c_three, type_b, 'draft', author);
        RAISE NOTICE 'OK 12  una arista une dos conceptos cualesquiera';
        passed := passed + 1;
    EXCEPTION WHEN others THEN
        RAISE WARNING 'FALLO 12: queda una frontera que no deberia existir: %', SQLERRM;
        failed := failed + 1;
    END;

    -- 12b. borrar un dominio no se lleva ningun concepto
    BEGIN
        DELETE FROM domain WHERE id = dom_a;
        IF (SELECT count(*) FROM concept WHERE id IN (c_one, c_two, c_three)) = 3 THEN
            RAISE NOTICE 'OK 12b borrar un dominio no toca el catalogo';
            passed := passed + 1;
        ELSE
            RAISE WARNING 'FALLO 12b: borrar un dominio se llevo conceptos por delante';
            failed := failed + 1;
        END IF;
    EXCEPTION WHEN others THEN
        RAISE WARNING 'FALLO 12b: no se pudo comprobar: %', SQLERRM;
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

    -- 23. dos usernames que solo se distinguen por mayusculas -> 0027
    --
    -- El login compara con lower(), asi que la unicidad tiene que hacerlo
    -- tambien. Mientras no lo hizo, "Autor" y "autor" eran dos filas legales
    -- que la consulta de login no sabia separar.
    BEGIN
        INSERT INTO app_user (username, email, role)
        VALUES ('CHK_AUTOR', 'chk_mayusculas@check.local', 'contributor');
        RAISE WARNING 'FALLO 23: se acepto un username duplicado por mayusculas';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 23  username duplicado por mayusculas rechazado';
        passed := passed + 1;
    END;

    -- 24. dos emails que solo se distinguen por mayusculas -> 0027
    BEGIN
        INSERT INTO app_user (username, email, role)
        VALUES ('chk_otro', 'CHK_AUTOR@CHECK.LOCAL', 'contributor');
        RAISE WARNING 'FALLO 24: se acepto un email duplicado por mayusculas';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 24  email duplicado por mayusculas rechazado';
        passed := passed + 1;
    END;

    -- 25. un email que en realidad es un username -> CHECK de forma (0027)
    --
    -- Esta es la puerta por la que se colaba la suplantacion: la unicidad era
    -- por columna, asi que nada impedia poner en `email` el username de otra
    -- cuenta. El login cruza las dos columnas y devolvia dos filas.
    BEGIN
        INSERT INTO app_user (username, email, role)
        VALUES ('chk_suplantador', 'chk_autor', 'contributor');
        RAISE WARNING 'FALLO 25: se acepto un email con forma de username';
        failed := failed + 1;
    EXCEPTION WHEN others THEN
        RAISE NOTICE 'OK 25  email sin forma de correo rechazado';
        passed := passed + 1;
    END;

    RAISE NOTICE '';
    IF failed > 0 THEN
        RAISE EXCEPTION '% de % garantias del esquema NO saltaron', failed, passed + failed;
    END IF;
    RAISE NOTICE '=== %/% garantias del esquema comprobadas ===', passed, passed + failed;
END $check$;

ROLLBACK;
