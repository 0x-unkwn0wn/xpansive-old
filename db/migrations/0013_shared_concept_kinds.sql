-- ============================================================
-- 0013 — "protocol", "algorithm" y "tool" pasan a genericas del motor
--
-- Las clasificaciones se reparten en dos: genericas (`domain_id IS NULL`, que ve
-- cualquier dominio) y propias de un dominio. El seed dejo cinco como propias de
-- "cs", y tres de ellas no lo son de verdad: un protocolo, un algoritmo y una
-- herramienta son categorias que cualquier dominio tecnico reconoce, y
-- ciberseguridad las necesita exactamente igual que informatica.
--
-- **Es una decision de modelado, no una correccion.** El criterio estricto para
-- que algo sea generico no es "lo compartirian cs y sec", sino "es una nocion del
-- motor" — y un dominio de derecho no tiene protocolos ni algoritmos. Lo que
-- deberia colgar de un padre comun a cs y sec cuelga aqui de la raiz, porque no
-- hay jerarquia de dominios. El coste, asumido a proposito: cualquier dominio
-- futuro vera estas tres en su lista.
--
-- Las dos que se quedan en "cs" son las que si son suyas: `operating_system` y
-- `language`, que ademas se llama "Lenguaje de programacion".
--
-- No se toca ni un solo `concept_version`: el trigger `check_concept_kind_domain`
-- acepta una clasificacion generica para un concepto de cualquier dominio, asi
-- que los conceptos ya publicados siguen validos sin moverles nada.
-- ============================================================

UPDATE concept_kind AS ck
   SET domain_id = NULL
 WHERE ck.code IN ('protocol', 'algorithm', 'tool')
   AND ck.domain_id = (SELECT id FROM domain WHERE code = 'cs')
   -- Idempotente y a salvo de uniq_concept_kind_code_generic: si ya existe una
   -- generica con ese codigo, esta fila se queda como esta en vez de reventar.
   AND NOT EXISTS (
     SELECT 1
       FROM concept_kind AS existing
      WHERE existing.code = ck.code
        AND existing.domain_id IS NULL
   );
