# Instrucciones de mantenimiento de Xpansive

Este archivo contiene reglas vigentes para agentes y contribuidores. La realidad del código, las migraciones, OpenAPI y la configuración ejecutable prevalece sobre cualquier texto histórico.

## Principios no negociables

1. Un concepto representa una identidad estable; su contenido cambia mediante versiones, nunca editando una versión publicada in-place.
2. Todo cambio al grafo publicado pasa por propuesta, validación, revisión humana y merge transaccional.
3. Las afirmaciones publicadas deben poder asociarse a evidencia; una falta de evidencia puede ser warning según la regla vigente.
4. `backend/src/engine` es genérico. No debe conocer conceptos concretos como TCP, Docker o PostgreSQL.
5. `backend/src/domain` contiene datos editoriales y seeds; no introduce reglas del motor.
6. Lo derivable del grafo se calcula, no se persiste sin una necesidad demostrada.
7. Lectura pública y escritura autenticada son contratos distintos. No relajar autorización en el cliente ni confiar en ella como control de seguridad.
8. Conceptos, relaciones y rutas comparten semántica de versionado: identidad, versión vigente mediante `*_head` y eventos.

## Arquitectura vigente

- `backend/src/engine`: identidad, propuestas, revisiones, merge, sesiones, conocimiento y rutas.
- `backend/src/domain`: seeds y contenido específico de las áreas.
- `backend/src/validation`: reglas puras y registro de validación.
- `backend/src/api`: Express, middleware, rutas y OpenAPI 3.1.
- `backend/src/graph`: traversal, métricas, snapshots e insights derivados.
- `backend/src/content`: cuerpos Markdown externos e inmutables.
- `backend/src/translation`: cola, proveedores, memoria, glosario y validación ES/EN.
- `db/migrations`: fuente de verdad del esquema, en SQL numerado.
- `frontend`: React/Vite, cliente generado desde OpenAPI y router History API.
- `compose.production.yml` y `.github/workflows/check.yml`: fuentes de verdad de producción y entrega.

Los nombres internos `phoenix`, `phoenix_knowledge` y `/home/kali/phoenix-knowledge` son deuda de compatibilidad. No se renombran por estética: afectan volúmenes, bases, servicios o el host de producción.

## Restricciones de diseño

- No editar migraciones aplicadas. Crear el siguiente fichero numerado; el runner verifica checksums.
- No cambiar un `slug` estable ni reutilizarlo como si fuera un título editable.
- No escribir directamente un nuevo estado publicado fuera del flujo de merge, salvo seeds/migraciones que preserven las mismas invariantes.
- No copiar conceptos dentro de rutas; las rutas referencian conceptos compartidos.
- No duplicar reglas de permisos en el frontend. La API entrega capacidades resueltas.
- No persistir análisis de grafo que pueden calcularse desde heads y relaciones vigentes.
- No modificar a mano `frontend/src/api/generated.ts`; ejecutar `npm run contract:generate`.
- No sobrescribir campos de traducción corregidos manualmente.
- No añadir dependencias pesadas sin justificar tamaño, mantenimiento y necesidad.
- No recuperar el hash-router: el router vigente usa History API y solo migra URLs antiguas `/#/...`.

## Flujo de desarrollo

1. Instalar con `npm ci` y levantar PostgreSQL con `npm run db:up`.
2. Aplicar `npm run migrate`; usar `npm run seed` solo para contenido inicial/aditivo.
3. Mantener cambios pequeños y coherentes, con tests cercanos a la conducta modificada.
4. Si cambia el contrato, editar `backend/src/api/openapi.ts`, la ruta y tests; regenerar el cliente.
5. Si cambia el esquema, añadir migración y actualizar tipos, checks y documentación.
6. Antes de entregar, ejecutar las validaciones apropiadas y declarar las que no pudieron ejecutarse.

## Comandos de validación

```bash
npm run lint
npm run typecheck
npm run build
npm run check
```

Con PostgreSQL disponible, ejecutar además:

```bash
npm run migrate
npm run db:check
npm run seed
npm test
```

`npm run check` ejecuta contrato OpenAPI, lint, typecheck, i18n y tests; CI ejecuta además build, migraciones, garantías del esquema y seed.

## Convenciones

- TypeScript estricto; errores HTTP con el sobre común de la API.
- SQL explícito para garantías que el modelo necesita: FKs compuestas, índices parciales, checks y triggers.
- Commits pequeños y descriptivos; no mezclar refactors ajenos con cambios funcionales.
- Documentación principal en español profesional; términos técnicos establecidos pueden quedar en inglés.
- Comentarios explican invariantes o razones, no repiten el código.

## Fuentes de verdad

| Tema | Fuente |
| --- | --- |
| Esquema | `db/migrations/*.sql` y `db/checks/schema_guarantees.sql` |
| Contrato HTTP | `backend/src/api/openapi.ts` y rutas Express |
| Scripts | `package.json` y package manifests de workspaces |
| Configuración | `backend/src/config.ts`, `.env.development`, `.env.example` |
| Desarrollo local | `docker-compose.yml` y `docs/development.md` |
| Producción | `compose.production.yml`, `deploy/*`, `.github/workflows/check.yml` |
| Traducción | `backend/src/translation/*` y `docs/translation-pipeline.md` |
| Decisiones del sistema | `docs/architecture.md` |

No uses antiguos números de fase como roadmap ni describas infraestructura futura que ya existe.
