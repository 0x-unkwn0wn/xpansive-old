# Arquitectura

## Descubrimiento y aprendizaje personal

Search consulta exclusivamente `concept_head → concept_version` publicado. PostgreSQL `pg_trgm` cubre coincidencias parciales en slug, nombre, resumen, cuerpo y traducciones publicables; el ranking pondera identidad y título por encima del texto largo y se estabiliza por slug.

Local Learning State es una capa anónima separada del grafo canónico. Su documento `xpansive-learning-state`, versión 2, guarda por `concept_id` solo estados atómicos `learning`/`understood` y las identidades de rutas editoriales que el visitante sigue. Se valida al leer, tolera corrupción y se sincroniza entre pestañas mediante `storage`. No requiere cuenta, no se sincroniza, puede perderse al limpiar datos del navegador y nunca se escribe en PostgreSQL. La migración desde v1 conserva estados de conceptos y descarta los antiguos objetivos basados en conceptos, porque no son equivalentes a rutas editoriales.

La vista `/mi-aprendizaje` permite seguir rutas editoriales y consultar conceptos en aprendizaje o entendidos. Una ruta se completa cuando todos sus conceptos requeridos están `understood`; el porcentaje se deriva localmente y nunca se persiste.

El área histórica `cs`/“Informática” se conserva únicamente como identidad de compatibilidad del seed. Sus rutas se organizan en áreas específicas —sistemas, backend, DevOps, software y lenguajes— sin cambiar sus IDs, slugs ni versiones; cuando queda vacía no se expone en el catálogo público.

El análisis adaptativo se calcula en runtime sobre el snapshot publicado y las relaciones marcadas `inDependencies`. El navegador puede enviar explícitamente IDs conocidos/en aprendizaje; el backend los valida, construye un subgrafo acotado, detecta ciclos y produce sugerencias deterministas. Es información complementaria para relacionar temas, nunca una ruta de aprendizaje ni un objetivo personal. Las únicas rutas que se siguen en producto son las editoriales versionadas.

## Propósito y límites

Xpansive representa conocimiento técnico como un grafo editorial verificable. El sistema separa identidad, contenido versionado, proceso de publicación y vistas derivadas para poder responder qué está vigente, cómo llegó a estarlo y con qué evidencia.

## Modelo

- Un `knowledge_space` agrupa áreas y conceptos que comparten un espacio semántico.
- Un área (`domain`, nombre histórico del esquema) organiza contenido editorial y rutas.
- `concept` conserva identidad y `slug`; `concept_version` conserva contenido; `concept_head` señala la versión vigente.
- Las relaciones siguen el mismo patrón de identidad, versión y head. El tipo declara dirección, inversa, simetría, ciclos y cardinalidad.
- Una `proposal` describe una creación, edición o deprecación. Guarda validación, base de versión y estado editorial.
- Una `review` registra aprobación, rechazo o petición de cambios. Autor y revisor no pueden ser la misma persona.
- El merge bloquea el head, revalida, sustituye la versión publicada y añade `graph_event` en una transacción.
- Las rutas separan `learning_path`, versiones y heads. Sus bloques dan contexto y referencian conceptos; no duplican sus artículos.

## Motor y dominio

`backend/src/engine` implementa mecanismos reutilizables: propuestas, revisiones, merge, versionado, sesiones, permisos y espacios. `backend/src/domain` conoce los conceptos y rutas concretos que siembra. Esta frontera evita convertir reglas editoriales de un área en invariantes globales.

Las reglas están en `backend/src/validation`. Primero resuelven identidades y estado; después comprueban invariantes del grafo. Los errores bloquean y los warnings informan al revisor. PostgreSQL repite las garantías que puede imponer con restricciones, índices y triggers; los ciclos y algunas políticas semánticas permanecen en el motor.

## Versionado y eventos

El contenido de una versión es inmutable. El estado editorial sí cambia de `published` a `superseded` al publicarse su sucesora. El head nunca debe apuntar a una versión inválida. `graph_event` registra movimientos publicados y permite auditar la evolución sin usar las propuestas como sustituto del estado vigente.

El contenido Markdown grande se externaliza mediante referencias inmutables en `content_data`; PostgreSQL conserva su identidad y metadatos. Ambos almacenamientos forman una unidad operativa.

## Conocimiento compartido y análisis

Los conceptos pertenecen al espacio y pueden usarse en varias áreas. Las relaciones y rutas no cruzan espacios. La navegación, métricas, prerrequisitos, niveles e insights se derivan de los heads y aristas vigentes en `backend/src/graph`; no se guardan como una segunda verdad.

## Backend y API

Express monta una API bajo `/api`. La autenticación usa una cookie de sesión opaca cuyo hash se almacena y puede revocarse. La lectura principal es pública; escritura, revisión y administración dependen del usuario y rol resueltos por el servidor.

OpenAPI 3.1 se mantiene en `backend/src/api/openapi.ts`. Desde él se genera `frontend/src/api/generated.ts`, y CI detecta divergencias.

## Frontend

React/Vite ofrece artículos, áreas, mapa Cytoscape, rutas, propuestas, perfil y administración. El router propio usa History API; Nginx y Vite proporcionan fallback de SPA. Las URLs hash antiguas se convierten solo como compatibilidad.

El cliente no decide autorización: muestra las capacidades calculadas por la API. Las relaciones conservan su lenguaje visual a partir de la semántica publicada por el backend.

## Traducción

El español es canónico. Un merge encola traducción inglesa sin bloquear la publicación. El worker compone contexto, glosario y protecciones, usa Ollama/Anthropic/LibreTranslate según configuración, valida determinísticamente y conserva las correcciones manuales por campo. Consulta [translation-pipeline.md](translation-pipeline.md).

## Decisiones vigentes

- SQL y Kysely, no un ORM que oculte triggers, índices parciales o FKs compuestas.
- Versiones y heads en lugar de editar filas publicadas.
- Revisión humana después de validación automática; ninguna sustituye a la otra.
- Conceptos compartidos y rutas por referencia para evitar copias divergentes.
- Análisis derivados para evitar cachés persistentes que se desincronicen.
- Cytoscape.js para layout de grafos generado, no un editor de posiciones manuales.

Los nombres internos `phoenix*` se conservan por compatibilidad con bases, volúmenes y el host existente. Son deuda nominal, no una arquitectura alternativa.
