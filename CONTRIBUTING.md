# Contribuir a Xpansive

Gracias por mejorar Xpansive. El proyecto valora cambios pequeños, verificables y coherentes con el modelo versionado del conocimiento.

## Preparar el entorno

Requiere Node.js 22, npm 10.9+ y Docker Compose.

```bash
git clone https://github.com/0x-unkwn0wn/xpansive.git
cd xpansive
npm ci
npm run db:up
npm run migrate
npm run seed
```

Consulta [docs/development.md](docs/development.md) para procesos, variables y troubleshooting.

## Ramas y commits

Crea una rama corta desde `master`, por ejemplo `fix/openapi-session` o `docs/backup-procedure`. Mantén commits descriptivos y centrados en una unidad coherente. No mezcles formateo masivo, refactors ajenos y conducta nueva.

No introduzcas dependencias pesadas sin explicar la necesidad, el impacto en bundle/imagen, mantenimiento y alternativas consideradas.

## Arquitectura que debe preservarse

- El motor en `backend/src/engine` no conoce conceptos concretos del dominio.
- Los datos y seeds específicos viven en `backend/src/domain`.
- El contenido publicado cambia mediante propuesta, validación, revisión y merge.
- Las versiones publicadas no se editan in-place y los slugs son identidades estables.
- El frontend no implementa por su cuenta permisos que decide el backend.
- Los análisis derivados del grafo no se persisten sin una razón explícita.

Lee [docs/architecture.md](docs/architecture.md) antes de modificar el modelo.

## Tests y checks

Añade o actualiza tests cerca de la conducta modificada. Antes de abrir una Pull Request:

```bash
npm run lint
npm run typecheck
npm run build
npm run check
```

Con PostgreSQL disponible, comprueba también migraciones, esquema y seed cuando el cambio los afecte:

```bash
npm run migrate
npm run db:check
npm run seed
```

Indica en la PR cualquier comando que no hayas podido ejecutar y el motivo.

## Migraciones

Añade un nuevo fichero SQL numerado en `db/migrations`. No modifiques una migración aplicada: el runner guarda su checksum y fallará. No hay down migrations automáticas; expresa correcciones con una migración posterior. Actualiza tipos, checks de esquema, tests y documentación cuando corresponda.

No uses `npm run db:reset` sobre datos que deban conservarse.

## API y OpenAPI

OpenAPI es el contrato público. Si cambias una ruta:

1. actualiza la implementación Express;
2. actualiza `backend/src/api/openapi.ts` y tests;
3. ejecuta `npm run contract:generate`;
4. revisa el cliente generado y ejecuta `npm run contract:check`.

No edites `frontend/src/api/generated.ts` a mano.

## Contenido y rutas

Los conceptos se comparten; una ruta los referencia y no copia sus artículos. Mantén el español como fuente canónica, conserva evidencia verificable y ejecuta las validaciones del motor. Los seeds deben poder repetirse sin duplicar ni destruir contenido existente.

## Traducciones

No sobrescribas correcciones humanas ni elimines las protecciones de código, URLs, enlaces o glosario. Para cambios del pipeline, añade tests de proveedor, validación y worker. Antes de regenerar en lote usa `--dry-run` y limita el alcance; consulta [docs/translation-pipeline.md](docs/translation-pipeline.md).

## Pull Requests

Una PR debe explicar problema, solución, decisiones y riesgos; incluir migraciones o capturas solo si aportan; enlazar el issue cuando exista; y listar validaciones exactas. Mantén el diff revisable. Los cambios de seguridad explotables se reportan por el proceso privado de [SECURITY.md](SECURITY.md), no mediante una PR pública inicial.
