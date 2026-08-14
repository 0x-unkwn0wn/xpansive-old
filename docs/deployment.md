# Desarrollo, CI y despliegue

Este documento describe la infraestructura versionada actual. No demuestra el estado del DNS, TLS, Cloudflare ni del host fuera del repositorio.

## Arquitectura de desarrollo

En local, `docker-compose.yml` levanta PostgreSQL 16 en `127.0.0.1:5433`. La API se ejecuta con Node en `localhost:3001` y Vite en `localhost:5173`; Vite envía `/api` al backend. Los perfiles opcionales de traducción proporcionan LibreTranslate y Ollama.

```bash
npm ci
npm run db:up
npm run migrate
npm run seed
npm run dev   # terminal 1
npm run web   # terminal 2
```

La guía completa está en [development.md](development.md).

## CI

`.github/workflows/check.yml` se ejecuta en pushes a `master`, Pull Requests y manualmente. El job `check`, sobre `ubuntu-latest`, usa Node 22 y PostgreSQL 16 y ejecuta:

1. `npm ci`.
2. lint y typecheck.
3. comprobación del contrato OpenAPI generado.
4. build de backend y frontend.
5. migraciones y garantías del esquema.
6. seed y tests.

El job `infrastructure` valida `compose.production.yml` y construye las imágenes `backend` y `web`. Ninguno despliega si falla.

## CD actual

El job `deploy` depende de `check` e `infrastructure`. Solo se ejecuta para `master` en un `push` o `workflow_dispatch`; las Pull Requests nunca despliegan.

El despliegue usa un runner GitHub Actions `self-hosted`, con timeout de 120 minutos y concurrencia exclusiva `xpansive-production-deployment` sin cancelación del despliegue en curso. En `/home/kali/phoenix-knowledge`:

1. Falla si el checkout de producción contiene cambios locales.
2. Hace `fetch`, cambia a `master` y sincroniza exactamente con `origin/master`.
3. exporta `GIT_COMMIT` y `BUILD_TIME` al entorno del job.
4. exige `.env.production` y valida la configuración Compose.
5. descarga las imágenes de `ollama` y `ollama-pull`.
6. ejecuta `docker compose up -d --build --remove-orphans`.
7. muestra `docker compose ps`.
8. libera imágenes y cache de build sin usar con más de 72h (`docker image prune -af` + `docker builder prune -f`, filtrados por antigüedad). Cada despliegue reconstruye `backend`/`web`/`migrate`/`seed`/`content-migrate` con el mismo tag y la versión anterior queda "dangling"; sin este paso se acumulan indefinidamente. No toca volúmenes con nombre — `postgres_data`, `content_data` y `ollama_models` son otro tipo de recurso y ni `image prune` ni `builder prune` pueden alcanzarlos.

El checkout usa internamente el nombre histórico `phoenix-knowledge`; cambiarlo requiere coordinar el host y el workflow.

## Infraestructura de producción

`compose.production.yml` define una red interna y estos servicios:

| Servicio | Responsabilidad | Arranque |
| --- | --- | --- |
| `database` | PostgreSQL 16 y estado relacional | healthcheck con `pg_isready` |
| `migrate` | Aplica migraciones SQL pendientes | tras PostgreSQL sano; termina |
| `seed` | Añade el contenido editorial ausente sin borrar ni reescribir el existente | tras migraciones; termina |
| `content-migrate` | Externaliza/migra cuerpos Markdown | tras el seed aditivo; termina |
| `ollama` | Inferencia local para traducciones | healthcheck con `ollama list` |
| `ollama-pull` | Descarga el modelo configurado | tras Ollama sano; termina |
| `backend` | API Express y pipeline de traducción | tras migraciones de contenido y modelo |
| `web` | SPA React, Nginx y proxy `/api` | tras el healthcheck HTTP del backend |

Nginx publica por defecto `127.0.0.1:18080`, sirve el fallback de History API y reenvía `/api` al backend. El repositorio presupone TLS delante de Nginx y contiene configuración de cabeceras y confianza de IP para un entorno compatible con Cloudflare, pero no versiona el túnel, DNS ni certificados. No debe afirmarse que esos recursos existen solo por la configuración de Nginx.

La configuración externa requerida para no separar accidentalmente SPA y API se
detalla en [external-agent-access.md](external-agent-access.md).

## Persistencia

- `postgres_data`: esquema, usuarios, sesiones, propuestas, versiones, heads, eventos, traducciones y metadatos.
- `content_data`: objetos Markdown externos bajo `/app/var`.
- `ollama_models`: modelos descargados; reconstruible, aunque costoso en tiempo y red.

Los dos primeros son datos primarios y deben respaldarse de forma consistente. Véase [operations.md](operations.md).

## Variables y secretos

`.env.production` no se versiona. Compose exige:

| Variable | Uso |
| --- | --- |
| `POSTGRES_PASSWORD` | contraseña de PostgreSQL |
| `PUBLIC_ORIGIN` | origen público permitido por CORS |

Opcionales relevantes: `PHOENIX_BIND_ADDRESS`, `PHOENIX_HTTP_PORT`, `TRANSLATION_PROVIDER`, `OLLAMA_MODEL`, `OLLAMA_CONTEXT_TOKENS`, `OLLAMA_TIMEOUT_MS`, `ANTHROPIC_API_KEY`, `SEED_PASSWORD` y `APP_VERSION`. `GIT_COMMIT` y `BUILD_TIME` los genera el workflow. La referencia completa está en `.env.example`.

No guardar `.env.production`, claves, cookies, dumps ni tokens en Git. El runner necesita acceso al repositorio, Docker/Compose y permisos para administrar el stack; su configuración y sus credenciales quedan fuera del repositorio.

## Healthchecks

- PostgreSQL: `pg_isready`.
- Ollama: `ollama list`.
- Backend: `GET /api/health`, que ejecuta una consulta real a PostgreSQL.
- `web`: `curl` local a `/`, definido en `deploy/frontend.Dockerfile` igual que el de `backend` — comprueba que Nginx sirve el shell de la SPA desde disco, no la disponibilidad del backend detrás del proxy (eso ya lo cubre el healthcheck de `backend` y el `depends_on` que ordena el arranque).
- `GET /api/admin/system-status` ofrece detalles y metadatos a administradores, no es una sonda pública.
- Ninguno de los healthchecks anteriores es supervisión externa: todos corren dentro del propio host y solo permiten a Compose reiniciar o esperar un contenedor. Si el host entero cae, nada lo notifica desde fuera — sigue pendiente.

## Rollback

No existe rollback automatizado ni imágenes versionadas en un registry. Como el job reconstruye desde el checkout y las migraciones avanzan, volver a un commit anterior puede ser incompatible con el esquema. No usar `git reset` como estrategia de rollback de datos. Antes de revertir una release se debe evaluar la compatibilidad de sus migraciones, preservar un backup y desplegar un commit correctivo o una migración compensatoria.

## Backup y restore

`deploy/backup.sh`, por cron en el host, respalda `postgres_data` y `content_data` juntos y sube el resultado por `rclone` si `BACKUP_RCLONE_REMOTE` está definido. Retención, destino y detalle completo en [operations.md](operations.md). La restauración sigue siendo manual y sin pruebas periódicas automatizadas — la producción no debe considerarse completamente preparada hasta resolver ese punto.

## Pendientes reales

- Definir y configurar el destino remoto (`BACKUP_RCLONE_REMOTE`) del backup; sin él, la copia no sale del host.
- Automatizar pruebas periódicas de restore aislado, y alertar si el cron de backup falla o deja de correr.
- Definir rollback compatible con migraciones y, si se adopta, imágenes inmutables/versionadas.
- Añadir supervisión externa: los healthchecks actuales (incluido el nuevo de `web`) solo actúan dentro del host, no avisan a nadie si el host entero deja de responder.
- Versionar o documentar operativamente el componente que termina TLS/túnel si el propietario decide incorporarlo al alcance del repositorio.
