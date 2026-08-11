# Xpansive para software y agentes

Xpansive mantiene una sola fuente de autoridad:

- Para personas: el frontend.
- Para software: REST y OpenAPI (`GET /api/openapi.json`).
- Para agentes: la API estable `/api/v1/agent` y el servidor MCP incluido.

Los tres clientes usan el mismo backend, autenticación y RBAC. Los roles reales son
`contributor`, `reviewer` y `admin`. Un agente nunca obtiene permisos adicionales.

## Modelo semántico

Los espacios agrupan dominios amplios. Las áreas (`domain` internamente) agrupan
rutas editoriales. Los conceptos son nodos globales dentro de un espacio; no
pertenecen a un área. Las relaciones son afirmaciones explícitas y sus tipos
publican su grupo, dirección y participación en análisis de dependencias,
aprendizaje y similitud. Las rutas son secuencias pedagógicas ordenadas. Que dos
conceptos sean consecutivos en una ruta no crea una relación técnica entre ellos.

Consulta `GET /api/relation-types` para el vocabulario semántico vivo y su significado.

## Ejemplos REST

```sh
curl 'https://api.xpansive.org/api/v1/agent/search?q=DNS&locale=es'
curl 'https://api.xpansive.org/api/v1/agent/concepts/dns/context?locale=es'
curl -X POST 'https://api.xpansive.org/api/v1/agent/graph/explore?locale=es' \
  -H 'Content-Type: application/json' \
  -d '{"conceptIds":["dns"],"depth":2}'
curl 'https://api.xpansive.org/api/v1/agent/routes/fundamentos-redes?locale=es'
```

Los endpoints públicos devuelven exclusivamente estado publicado. Se puede solicitar
`locale=es` o `locale=en`; las respuestas identifican el idioma cuando procede.

## Autenticación y colaboración

Una sesión web autenticada puede crear un token personal con
`POST /api/auth/api-tokens`. El secreto `xp_pat_...` se muestra una sola vez; la base
solo guarda SHA-256. Los tokens pueden listarse y revocarse y pueden expirar.

```sh
curl -X POST 'https://api.xpansive.org/api/proposals' \
  -H 'Authorization: Bearer xp_pat_REDACTED' \
  -H 'Content-Type: application/json' \
  -d '{"kind":"edit_concept","targetSlug":"dns","payload":{"locale":"es","summary":"..."}}'
```

Esta llamada usa exactamente el workflow normal de propuestas. Las revisiones y el
merge siguen en sus endpoints existentes y el backend comprueba `reviewer`/`admin`,
incluida la prohibición de autorrevisión.

## MCP

El endpoint remoto público usa MCP Streamable HTTP:

```text
https://api.xpansive.org/mcp
```

Las tools de lectura funcionan sin credenciales. Para `xpansive.create_proposal`,
el cliente debe enviar `Authorization: Bearer xp_pat_...`; se aplican el mismo
workflow, RBAC y auditoría que en REST. El transporte es stateless y responde en
JSON, por lo que funciona detrás de Cloudflare y con varias réplicas sin compartir
sesiones en memoria.

El modo local `stdio` sigue disponible. Ejecuta `npm run mcp --workspace backend` con:

Ejecuta `npm run mcp --workspace backend` con:

- `XPANSIVE_API_URL` (por defecto `http://localhost:3000/api`).
- `XPANSIVE_API_TOKEN` opcional para colaboración.

Tools: `xpansive.search`, `xpansive.get_space`, `xpansive.get_area`,
`xpansive.get_concept`, `xpansive.get_concept_context`, `xpansive.get_route`,
`xpansive.explore_graph` y `xpansive.create_proposal`.

Las URLs REST/MCP públicas y los pasos de Cloudflare están inventariados en
[external-agent-access.md](external-agent-access.md).

## Metadatos pedagógicos estructurados

Cada versión de ruta puede declarar, mediante el mismo workflow de propuestas:

- `prerequisiteConcepts`: conceptos previos obligatorios o recomendados.
- `objectives`: objetivos con código estable y conceptos que cubren.
- `outcomes`: nivel alcanzado por concepto (`awareness`, `understanding`,
  `application` o `mastery`).
- `coverage`: cálculo de conceptos presentes frente a resultados declarados.

El texto libre histórico (`prerequisites` y `learningOutcome`) sigue disponible,
pero no se considera evidencia computable. Al publicar una ruta que ya declara
resultados estructurados, todos sus conceptos deben tener un nivel de salida.

La fase 2 añade `selection.priority`, `selection.goalCodes` y alternativas explícitas
`substitutable` o `complementary`, siempre con justificación editorial. El endpoint
`POST /api/v1/agent/learning-path` y la tool `xpansive.find_learning_path` seleccionan
de forma determinista: cobertura explícita del objetivo, prerrequisitos obligatorios,
objetivo solicitado, prioridad editorial, duración, dificultad y slug estable. La
respuesta incluye todos los candidatos, sus requisitos ausentes y la política usada;
no llama a un LLM ni deduce equivalencias por parecido.

## Operaciones compuestas

Los clientes deben elegir la operación de intención más alta que cubra la pregunta y reservar las primitivas para profundizar:

- `xpansive.get_learning_plan`: objetivo + conocimientos previos; resuelve aliases, faltantes, orden, rutas y evidencia.
- `xpansive.compare_concepts`: hechos estructurales para comparar entre 2 y 10 conceptos.
- `xpansive.analyze_route`: secuencia, prerrequisitos, transiciones y discontinuidades deterministas de una ruta.
- `xpansive.get_area_overview`: mapa resumido y acotado de un área.
- `xpansive.get_concept_learning_context`: contexto pedagógico autocontenido de un concepto.
- `xpansive.resolve_concepts` y `xpansive.get_concepts`: resolución y lectura batch, hasta 50 términos.

Las mismas operaciones están en REST bajo `/api/v1/agent`: `learning-plan`, `compare-concepts`, `resolve-concepts`, `concepts/batch`, `routes/:slug/analysis`, `areas/:code/overview` y `concepts/:id/learning-context`. Todos los resultados distinguen relaciones explícitas de inferencias derivadas del orden de ruta o de métricas. La resolución sólo usa UUID, slug, título localizado y aliases editoriales; nunca inventa equivalencias.

La resolución declara además `matchedBy` (`id`, `slug`, `localized_title` o
`alias`) y `matchedValue`. Su índice compacto se conserva junto a la revisión
del snapshot: una revisión nueva lo invalida automáticamente.

`get_learning_plan` no mezcla los prefijos de todas las rutas. El selector
existente determina una `primaryRoute`; sólo su orden alimenta el itinerario
principal y el resto aparece en `alternativeRoutes`. `coveragePolicy` vale
`explicit_only`: Xpansive no presupone silenciosamente que conocer un concepto
implique conocer todos sus fundamentos. Cada paso incluye un `score` con las
señales deterministas que lo componen.

Las respuestas MCP incluyen tanto el bloque de texto JSON compatible como
`structuredContent`. La telemetría añade bytes de respuesta, referencias
embebidas, truncado y hit/miss del catálogo, sin registrar los términos de la
consulta. El análisis de ruta separa señales `info` y `warning` para ausencia de
arista directa, conexión sólo mediante intermediario y saltos de distancia al
fundamento; son señales mecánicas, no juicios editoriales.

## Presupuesto conceptual de llamadas

| Consulta | Tool preferida | Antes orientativo | Después esperado |
|---|---|---:|---:|
| ¿Qué es DNS? | `get_concept` (o `search` si no se conoce el slug) | 2–3 | 1–2 |
| Aprender Kubernetes con Linux, Docker y redes | `get_learning_plan` | ~13 | 1; 2 si hay ambigüedad que el usuario deba resolver |
| Comparar TCP y QUIC | `compare_concepts` | 4–8 | 1 |
| Analizar fundamentos de redes | `analyze_route` | 5–20 | 1 |
| Relacionar HTTP/3, QUIC, UDP y TLS | `explore_graph` | 4–12 | 1 |

No se automatiza un LLM en este benchmark: el criterio verificable es que el contrato de una llamada contiene las referencias compactas, posiciones, semántica y evidencia necesarias para redactar la respuesta básica.

## Auditoría de granularidad

| Tool | Nivel | Operaciones evitadas | Caso principal | Solapamiento intencional |
|---|---|---:|---|---|
| `search` | primitive | 0 | descubrir una entidad | `resolve_concepts` para términos exactos en lote |
| `get_concept` | primitive | 0 | ficha individual | contextos compuestos ya embeben referencias |
| `get_concept_context` | primitive | 2–4 | relaciones/adyacencia de una ficha | `get_concept_learning_context` añade posición completa |
| `get_route` | primitive | 0 | contenido editorial ordenado | `analyze_route` añade análisis estructural |
| `explore_graph` | primitive/bounded | 3–10 | subgrafo libre multiconcepto | comparaciones con intención usan `compare_concepts` |
| `find_learning_path` | composite legacy | 2–4 | seleccionar ruta con IDs resueltos | servicio de selección reutilizado por `get_learning_plan` |
| `get_learning_plan` | composite | 8–15 | target + known | supersede la cadena manual, sin romperla |
| `compare_concepts` | composite | 4–20 | comparación estructural | no redacta diferencias lingüísticas |
| `analyze_route` | composite | 5–50 | ruta completa | reutiliza detalle y snapshot |
| `get_area_overview` | composite | 5–50 | organización de área | salida acotada, no vuelca el grafo |
