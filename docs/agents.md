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
