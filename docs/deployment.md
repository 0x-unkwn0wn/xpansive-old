# Desarrollo y despliegue

Este documento describe el estado preparado del repositorio. No crea recursos de Cloudflare, servidores, secretos, DNS, certificados ni despliegues automáticos.

## Requisitos

- Node.js 22 y npm compatible con el lockfile v3.
- Docker Engine con Docker Compose v2.
- PostgreSQL no es necesario en el host: el Compose de desarrollo lo publica en `127.0.0.1:5433`.

Instala siempre desde la raíz para respetar los workspaces y el lockfile único:

```shell
npm ci
```

## Desarrollo

Los valores seguros compartidos están en `.env.development`. Si una máquina necesita otros puertos o rutas, crea `.env`; está ignorado por Git y tiene precedencia sobre `.env.development`.

En tres terminales:

```shell
npm run db:up
npm run migrate
npm run seed
```

```shell
npm run dev
```

```shell
npm run web
```

La interfaz queda en `http://localhost:5173`; Vite envía `/api` a `http://127.0.0.1:3001`. El backend escucha en 3001 y PostgreSQL en 5433.

El frontend usa History API: las URLs públicas tienen forma `/conceptos/tcp`,
sin `#`. Vite resuelve las rutas directas en desarrollo. En producción, Nginx
aplica `try_files $uri $uri/ /index.html`; el `_redirects` copiado al artefacto
ofrece el fallback equivalente si el mismo build se sirve desde Pages. Al
arrancar, los enlaces históricos `/#/…` se convierten con `replaceState`,
conservando sus parámetros sin añadir una entrada al historial.

El seed puede repetirse y usa `phoenix-local-dev` sólo en desarrollo. Para probar otra contraseña, define `SEED_PASSWORD` en `.env`.

### Traducción opcional

```shell
npm run translator:up
npm run translate
```

`translate` vacía la cola y termina. `translate:watch` mantiene el worker del backend activo. LibreTranslate no se inicia sin el perfil `translation` y no forma parte actualmente del Compose de producción.

### Parar desarrollo

```shell
npm run db:down
```

Este comando conserva los volúmenes. `docker compose down -v` borraría los datos locales y no debe usarse si se quieren conservar.

## Variables de entorno

El esquema es:

- `.env.example`: catálogo versionado de variables, sin secretos.
- `.env.development`: valores versionados y seguros para desarrollo.
- `.env`: override local compatible con el sistema anterior; no versionado.
- `.env.production`: configuración y secretos de cada instalación; no versionado.

El backend carga primero las variables ya presentes en el proceso, luego `.env` y finalmente `.env.<NODE_ENV>`. Ningún fichero sobrescribe valores ya definidos. Vite lee los ficheros de la raíz, pero sólo publica en el bundle variables con prefijo `VITE_`.

### Backend

| Variable | Obligatoria | Descripción |
|---|---:|---|
| `NODE_ENV` | no | `development`, `test` o `production`. |
| `DATABASE_URL` | no | URL completa; es la opción habitual fuera de Compose. |
| `PGHOST`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | juntas | Campos separados usados por producción Docker. |
| `PGPORT` | no | Puerto PostgreSQL; 5432 por defecto con `PGHOST`. |
| `PORT` | no | Puerto HTTP; 3001 por defecto. |
| `FRONTEND_ORIGIN` | sí en producción | Origen exacto admitido por CORS, sin ruta. |
| `COOKIE_SECURE` | sí en producción | Debe ser `true` con `NODE_ENV=production`. |
| `TRUST_PROXY_HOPS` | no | Proxies inversos confiables delante de Express. |
| `CONTENT_DIR` | no | Ruta de Markdown externo. Compose la fija al volumen persistente. |
| `LOGIN_RATE_LIMIT_WINDOW_MS` | no | Ventana del límite de login. |
| `LOGIN_RATE_LIMIT_IDENTIFIER_MAX` | no | Fallos máximos por identidad y ventana. |
| `LOGIN_RATE_LIMIT_IP_MAX` | no | Fallos máximos por IP y ventana. |
| `SEED_PASSWORD` | para seed de producción | Contraseña inicial; el seed se niega a usar el valor local en producción. |
| `TRANSLATION_URL` | no | URL de LibreTranslate. |
| `TRANSLATION_BATCH_SIZE` | no | Trabajos por ciclo del worker. |
| `TRANSLATION_WORKER_STOP` | no | `true` solicita detener el worker. |
| `APP_VERSION`, `GIT_COMMIT`, `BUILD_TIME` | no | Metadatos del endpoint de estado. |

### Frontend

`VITE_API_BASE_URL` es una variable de build, no de runtime. Debe ser un origen sin `/api` final:

- vacía: usa `/api` en el mismo origen; conserva Vite y Nginx actuales;
- futura Pages: `https://api.xpansive.org`.

No introduzcas secretos con prefijo `VITE_`: Vite los incorpora al JavaScript público.

### Compose de producción

| Variable | Obligatoria | Descripción |
|---|---:|---|
| `POSTGRES_PASSWORD` | sí | Contraseña larga y aleatoria de PostgreSQL. |
| `PUBLIC_ORIGIN` | sí | Origen del frontend que Compose pasa como `FRONTEND_ORIGIN`. |
| `PHOENIX_BIND_ADDRESS` | no | `127.0.0.1` por defecto. No exponer sin revisar el modelo de proxy/IP real. |
| `PHOENIX_HTTP_PORT` | no | 18080 por defecto. |
| `SEED_PASSWORD` | sólo seed | No se usa durante el arranque normal. |

## Build y comprobaciones

```shell
npm run build
npm run check
```

`build` compila backend y frontend. `check` comprueba contrato OpenAPI, lint, tipos y tests; necesita PostgreSQL local iniciado. El resultado estático de Vite queda en `frontend/dist` y el backend compilado en `backend/dist`.

Para simular el build futuro de Pages sin desplegar:

```powershell
$env:VITE_API_BASE_URL='https://api.xpansive.org'
npm run build --workspace frontend
Remove-Item Env:VITE_API_BASE_URL
```

Cloudflare Pages deberá usar como directorio de salida `frontend/dist`. El comando exacto y la versión de Node deben configurarse en Cloudflare en una fase posterior.

## Producción con Docker

Crea `.env.production` localmente con al menos:

```dotenv
POSTGRES_PASSWORD=TODO-generar-un-secreto-largo
PUBLIC_ORIGIN=https://xpansive.org
PHOENIX_BIND_ADDRESS=127.0.0.1
PHOENIX_HTTP_PORT=18080
SEED_PASSWORD=TODO-generar-otro-secreto-largo
```

Los valores `TODO-...` son marcadores y deben reemplazarse antes de arrancar. Valida y construye:

```shell
docker compose --env-file .env.production -f compose.production.yml config --quiet
docker compose --env-file .env.production -f compose.production.yml build
```

Arranca la aplicación completa:

```shell
docker compose --env-file .env.production -f compose.production.yml up -d --build --wait
```

El orden efectivo es PostgreSQL saludable, migraciones SQL, migración de contenido, backend saludable y Nginx. La aplicación queda publicada sólo en `127.0.0.1:18080` salvo override explícito.

Comprueba:

```shell
docker compose --env-file .env.production -f compose.production.yml ps
docker compose --env-file .env.production -f compose.production.yml logs migrate content-migrate backend
```

`compose.production.yml` incluye toda la aplicación actual: base, tareas one-shot, API y servidor web. Cuando Pages sirva el frontend, el servicio `web` seguirá siendo el proxy local previsto para la API hasta que se tome y documente una decisión sobre el origen exacto del túnel.

### Datos persistentes

- `postgres_data`: base de datos.
- `content_data`: contenido Markdown.

No existe todavía una política de backup/restore. **TODO**: definir destino, cifrado, retención y una prueba periódica de restauración para ambos volúmenes antes del primer despliegue real.

### Seed de producción

El arranque no ejecuta seed. Si una instalación nueva lo necesita, después de reemplazar `SEED_PASSWORD`:

```shell
docker compose --env-file .env.production -f compose.production.yml run --rm backend npm run seed --workspace backend
```

**TODO**: confirmar si producción debe nacer con el catálogo sembrado completo o con una provisión distinta. Esa decisión no se deduce de la infraestructura y no se automatiza aquí.

## CI

`.github/workflows/check.yml` ejecuta dos jobs sin secretos y sin permisos de escritura:

- aplicación: lint, tipos, contrato, build, migraciones, garantías SQL, seed y tests;
- infraestructura: normalización de Compose y build de las imágenes de backend y web.

No publica imágenes, no modifica GitHub, no conecta por SSH y no despliega.
Se activa con cada push, incluido `master`. Por tanto este repositorio sólo
permite atribuir a GitHub Actions el CI; cualquier despliegue automático de
Cloudflare conectado directamente a GitHub es un CD separado y debe comprobarse
en Cloudflare o contra el dominio público.

## Integración futura con Cloudflare

La topología preparada es:

```text
GitHub -> Cloudflare Pages -> https://xpansive.org
GitHub -> futuro deploy -> Docker Compose -> API/PostgreSQL
                                      `-> futuro Tunnel -> https://api.xpansive.org
```

Pasos deliberadamente pendientes:

1. Crear el proyecto Pages y configurar `VITE_API_BASE_URL=https://api.xpansive.org`.
2. Configurar fallback de SPA y headers de Pages; la CSP deberá permitir `connect-src https://api.xpansive.org`.
3. Decidir si `cloudflared` corre en el host, en este Compose o en otro stack. Esa decisión fija la red confiable y debe revisarse junto con `TRUST_PROXY_HOPS` y `deploy/nginx.conf`.
4. Crear el túnel, DNS y certificados gestionados por Cloudflare.
5. Elegir registry, tags inmutables, estrategia de rollback y GitHub Secrets.
6. Añadir un workflow de deploy con aprobación y concurrencia de producción.
7. Probar en navegador login, logout y renovación/caducidad de sesión entre ambos subdominios.

Nada de esa lista está implementado por este cambio.
