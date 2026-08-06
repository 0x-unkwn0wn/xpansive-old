# Auditoría de infraestructura

Fecha de auditoría: 2026-08-06. Rama inspeccionada: `master`.

Este informe conserva la fotografía de partida observada antes de aplicar las fases 2–8. El estado final de los hallazgos corregibles queda resumido a continuación para que las afirmaciones históricas no se confundan con la configuración resultante.

| Hallazgo inicial | Estado tras el trabajo |
|---|---|
| Frontend limitado a `/api` relativo | Resuelto con `VITE_API_BASE_URL`; vacío conserva el comportamiento anterior. |
| Backend limitado a cargar `.env` | Resuelto: `.env` sigue siendo compatible y se añaden `.env.<NODE_ENV>`. |
| Falta de `.env.development` | Resuelto; `.env.production` permanece ignorado y el ejemplo duplicado se retiró. |
| Sin healthcheck de aplicación | Resuelto para backend; Compose espera a la API saludable antes de Nginx. |
| CI sin comprobación Docker | Resuelto con un job de infraestructura sin despliegue. |
| Documentación de despliegue incompleta | Resuelto en `docs/deployment.md`. |
| Backup/restore, ejecución de Tunnel, registry y rollback | Pendientes; requieren decisiones operativas externas al código. |

## Convenciones del informe

- **Verificado**: la afirmación se apoya directamente en archivos, scripts o comandos del repositorio.
- **Inferencia**: conclusión razonable a partir del código, pero no confirmada por una configuración externa o por un despliegue real.
- **No verificable**: requiere acceso o información que no está en el repositorio.

## 1. Arquitectura actual

### Componentes versionados

- **Verificado**: es un monorepo npm privado con workspaces `backend` y `frontend` (`package.json`). El lockfile raíz fija las dependencias de ambos.
- **Verificado**: el frontend es una SPA React 19 compilada con Vite 7 y TypeScript (`frontend/package.json`, `frontend/vite.config.ts`).
- **Verificado**: el backend es una API Express 5 en TypeScript, compilada a ESM para Node.js (`backend/package.json`, `backend/tsconfig.json`). Usa Kysely y `pg` para PostgreSQL.
- **Verificado**: PostgreSQL 16 es la única base de datos configurada en Compose (`docker-compose.yml`, `compose.production.yml`).
- **Verificado**: las migraciones son SQL propias ejecutadas en orden y registradas con checksum por `backend/src/db/migrate.ts`.
- **Verificado**: el contenido Markdown externo se guarda fuera de PostgreSQL bajo `CONTENT_DIR`; producción usa un volumen Docker persistente (`backend/src/config.ts`, `compose.production.yml`).
- **Verificado**: no existe un workspace o servicio de aplicación independiente en `worker/`; el directorio sólo contiene un directorio `test` vacío y no tiene archivos versionados.
- **Verificado**: sí existe un worker de traducción dentro del backend (`backend/src/translation/worker.ts`). Se ejecuta mediante scripts npm y, en desarrollo, consume LibreTranslate opcional (`docker-compose.yml`). No está declarado como servicio en el Compose de producción.
- **Inferencia**: el worker de traducción no forma parte del arranque normal de producción porque no aparece en `compose.production.yml`; no se puede determinar si se ejecuta manualmente en el host.

### Topología Docker actual de producción

```text
cliente -> 127.0.0.1:${PHOENIX_HTTP_PORT} -> Nginx (web)
                                             |-> SPA estática
                                             `-> /api/* -> backend:3001
                                                              |
                                                              `-> database:5432

migrate -> database
content-migrate -> database + volumen content_data
backend -> database + volumen content_data
```

- **Verificado**: sólo Nginx publica un puerto y, por defecto, queda enlazado a loopback.
- **Verificado**: backend y PostgreSQL sólo están expuestos en la red interna de Compose.
- **Inferencia**: un proceso externo como `cloudflared` consume el puerto de loopback. No existe configuración de Cloudflare Tunnel en el repositorio y por tanto no puede verificarse.

## 2. Flujo de despliegue actual

- **Verificado**: GitHub Actions sólo ejecuta CI en cada `push` y `pull_request` (`.github/workflows/check.yml`). No hay jobs de publicación o despliegue.
- **Verificado**: el flujo de producción documentado parcialmente por los archivos consiste en copiar `.env.production.example` a `.env.production` y ejecutar Compose con ese archivo. Compose construye imágenes locales desde el checkout.
- **Verificado**: al levantar producción, `database` debe estar saludable; después se ejecuta `migrate`; después `content-migrate`; finalmente arranca `backend`, y `web` depende de `backend`.
- **Verificado**: las imágenes no se publican en un registry y no contienen metadatos de commit/build configurados por Compose.
- **No verificable**: no hay evidencia en el repositorio sobre qué máquina ejecuta producción, cómo recibe el código, quién lanza Compose, cómo se realizan backups ni cómo se hace rollback.

## 3. Dependencias entre frontend y backend

- **Verificado**: el cliente usa rutas relativas `/api...` en `frontend/src/api/client.ts`.
- **Verificado**: en desarrollo Vite redirige `/api` a `http://127.0.0.1:3001`; en el contenedor web Nginx redirige `/api/` a `backend:3001`.
- **Verificado**: el contrato TypeScript del cliente se genera desde el OpenAPI del backend (`contract:generate`/`contract:check`, `frontend/src/api/generated.ts`).
- **Verificado**: la autenticación usa una cookie HTTP-only y `fetch(..., { credentials: "include" })`. El backend configura CORS con un único `FRONTEND_ORIGIN` y credenciales.
- **Verificado**: la cookie es `Secure` en producción, `SameSite=Lax`, host-only y con ruta `/` (`backend/src/api/cookies.ts`).
- **Inferencia**: `https://xpansive.org` y `https://api.xpansive.org` son orígenes distintos pero pertenecen al mismo site; la cookie host-only de la API puede seguir usándose con `credentials: "include"` y CORS correcto. Esto debe verificarse con una prueba real de navegador cuando existan ambos endpoints.
- **Riesgo verificado**: el frontend no admite todavía configurar una API absoluta para Cloudflare Pages; siempre llama a su propio origen.
- **Riesgo verificado**: el mensaje de error de red menciona siempre `http://localhost:3001`, aunque el destino real se alcance mediante proxy.

## 4. Cómo se construye cada componente

### Raíz

- **Verificado**: requiere `npm ci` en la raíz. `npm run build` compila primero backend y luego frontend.
- **Verificado**: no se declara `engines` ni `packageManager`; CI e imágenes usan Node 22, pero un entorno local podría elegir otra versión.

### Backend

- **Verificado**: `tsc -p backend/tsconfig.json` genera `backend/dist` con destino ES2022 y módulos NodeNext.
- **Verificado**: `deploy/backend.Dockerfile` instala el lockfile completo en una etapa Node 22, compila el backend y crea una imagen runtime con sólo dependencias de producción, JavaScript compilado y migraciones SQL.

### Frontend

- **Verificado**: `tsc -b && vite build` genera `frontend/dist`.
- **Verificado**: `deploy/frontend.Dockerfile` compila con Node 22 y copia el resultado a Nginx 1.27.
- **Verificado**: no hay variables Vite (`VITE_*`) consumidas actualmente.

### Worker de traducción

- **Verificado**: se ejecuta desde TypeScript mediante `tsx`, sin artefacto o Dockerfile separado. `translate` procesa hasta vaciar la cola; `translate:watch` permanece en ejecución; `translate:labels` rellena etiquetas.

## 5. Cómo se ejecuta cada componente

### Desarrollo

- **Verificado**: `npm run db:up` inicia PostgreSQL en `localhost:5433`.
- **Verificado**: `npm run dev` inicia el backend en modo watch, por defecto en el puerto 3001.
- **Verificado**: `npm run web` inicia Vite en el puerto 5173 y hace proxy de `/api` al backend.
- **Verificado**: LibreTranslate es opt-in mediante el perfil `translation` (`npm run translator:up`).
- **Verificado**: no existe un único script que levante simultáneamente base, backend y frontend.

### Producción Docker

- **Verificado**: el backend ejecuta `node backend/dist/src/api/server.js` como usuario no root.
- **Verificado**: Nginx sirve la SPA, aplica fallback a `index.html` y proxy inverso para `/api/`.
- **Verificado**: migraciones de esquema y contenido son contenedores one-shot anteriores al backend.
- **Verificado**: no existe healthcheck para backend o web; `depends_on` de `web` sólo comprueba que el contenedor backend haya arrancado, no que esté listo.

## 6. Variables de entorno utilizadas

| Variable | Consumidor | Estado y uso |
|---|---|---|
| `DATABASE_URL` | backend, tests, CI | **Verificado**: conexión completa; tiene fallback local. |
| `PGHOST`, `PGPORT`, `PGUSER`, `PGPASSWORD`, `PGDATABASE` | backend en Compose | **Verificado**: alternativa segura a interpolar credenciales en una URL. |
| `PORT` | backend | **Verificado**: puerto HTTP, 3001 por defecto. |
| `NODE_ENV` | backend | **Verificado**: valida `development`, `test` o `production`; fuerza cookies seguras en producción y protege el seed. |
| `FRONTEND_ORIGIN` | backend | **Verificado**: origen CORS exacto; `http://localhost:5173` por defecto. |
| `COOKIE_SECURE` | backend | **Verificado**: controla `Secure`; no puede ser falso en producción. |
| `TRUST_PROXY_HOPS` | backend | **Verificado**: número de proxies confiables de Express. |
| `LOGIN_RATE_LIMIT_WINDOW_MS` | backend | **Verificado**: ventana del límite de login. |
| `LOGIN_RATE_LIMIT_IDENTIFIER_MAX` | backend | **Verificado**: fallos máximos por identidad. |
| `LOGIN_RATE_LIMIT_IP_MAX` | backend | **Verificado**: fallos máximos por IP. |
| `CONTENT_DIR` | backend | **Verificado**: almacenamiento Markdown. |
| `TRANSLATION_URL` | worker | **Verificado**: endpoint LibreTranslate. |
| `TRANSLATION_BATCH_SIZE` | worker | **Verificado**: trabajos por ciclo. |
| `TRANSLATION_WORKER_STOP` | worker | **Verificado**: detiene el bucle cuando vale `true`. No estaba documentada en los ejemplos. |
| `SEED_PASSWORD` | seed | **Verificado**: contraseña inicial; obligatoria con `NODE_ENV=production`. |
| `APP_VERSION`, `GIT_COMMIT`, `BUILD_TIME` | endpoint de estado | **Verificado**: metadatos opcionales; Compose no los define. |
| `POSTGRES_PASSWORD` | Compose producción | **Verificado**: secreto obligatorio de PostgreSQL. |
| `PUBLIC_ORIGIN` | Compose producción | **Verificado**: se transforma en `FRONTEND_ORIGIN`. |
| `PHOENIX_BIND_ADDRESS` | Compose producción | **Verificado**: bind de Nginx, loopback por defecto. |
| `PHOENIX_HTTP_PORT` | Compose producción | **Verificado**: puerto Nginx, 18080 por defecto. |
| `LT_LOAD_ONLY`, `LT_DISABLE_WEB_UI` | LibreTranslate | **Verificado**: fijadas por Compose de desarrollo. |

- **Verificado**: `dotenv` carga únicamente `.env` desde la raíz; `.env.development` aún no se utiliza.
- **Verificado**: `.env` y `.env.production` están ignorados; `.env.production.example` está versionado.
- **Verificado**: no se encontraron secretos versionados en los ejemplos; contienen sólo credenciales locales conocidas y marcadores explícitos de sustitución.

## 7. Docker

### Aspectos correctos verificados

- Builds multi-stage, instalación reproducible con `npm ci`, runtime del backend sin devDependencies y usuario no root.
- PostgreSQL con volumen y healthcheck.
- Migraciones antes del tráfico de aplicación.
- Red interna y publicación de Nginx en loopback por defecto.
- Volumen compartido y persistente para contenido entre migrador y backend.
- `docker compose --env-file .env.production.example -f compose.production.yml config --quiet` valida correctamente.

### Riesgos y carencias verificadas

- Las imágenes base usan tags mutables (`node:22-bookworm-slim`, `nginx:1.27-alpine`, `postgres:16-alpine`, LibreTranslate `latest`) y no digest.
- El servicio web de producción mezcla frontend y proxy de API; sigue siendo necesario para el Compose completo aunque el frontend futuro se publique también en Pages.
- No hay healthcheck de aplicación ni política de límites de recursos.
- No se configura logging/rotación de Docker.
- No hay servicio de traducción en producción.
- No hay procedimiento automatizado de backup o restore.
- La imagen frontend no recibe configuración de API durante el build.

## 8. GitHub Actions

- **Verificado**: un solo workflow, `check`, se ejecuta en todas las ramas y pull requests con permisos de sólo lectura.
- **Verificado**: usa Node 22, cache npm y PostgreSQL 16; ejecuta instalación, lint, typecheck, contrato, build, migraciones, garantías SQL, seed y tests.
- **Verificado**: cancela ejecuciones antiguas de la misma referencia.
- **Verificado**: las acciones están fijadas por versión mayor (`@v4`), no por SHA.
- **Verificado**: no hay workflow de despliegue, secrets ni permisos de escritura.
- **Riesgo verificado**: CI no valida los Dockerfiles ni el modelo normalizado de Compose.
- **Riesgo verificado**: CI no fija explícitamente un timeout por job.

## 9. Riesgos detectados

1. **Alto, verificado**: el frontend compilado no puede apuntar a `https://api.xpansive.org`; las rutas relativas irían a Cloudflare Pages.
2. **Medio, verificado**: la estrategia `.env.development` solicitada no está implementada; el backend sólo carga `.env`.
3. **Medio, verificado**: no hay healthchecks HTTP de backend/web, lo que reduce la fiabilidad de arranque y supervisión.
4. **Medio, inferencia**: la autenticación cross-origin debe probarse en navegador antes de desplegar. El diseño actual es compatible en principio, pero CORS, cookies y cachés sólo se validan por completo en el entorno real.
5. **Medio, verificado**: no existe backup/restore documentado para los dos estados persistentes: PostgreSQL y contenido Markdown.
6. **Medio, verificado**: tags mutables reducen la reproducibilidad binaria de Docker, aunque npm sí está fijado por lockfile.
7. **Bajo, verificado**: el nombre heredado `phoenix` permanece en contenedores, volúmenes, usuario/base y cookie. Cambiarlo implicaría migración y puede romper instalaciones; no debe hacerse como limpieza cosmética.
8. **Bajo, verificado**: no se declaran versiones de Node/npm para desarrollo fuera de CI/Docker.

## 10. Inconsistencias

- **Verificado**: el objetivo denomina “worker” como componente a inspeccionar, pero no existe uno independiente versionado; el worker real es un módulo del backend.
- **Verificado**: `.env.production.example` representa el esquema deseado, pero el nombre objetivo es `.env.production` no versionado y `.env.example`/`.env.development` versionados. Falta `.env.development` y sobra una duplicación conceptual que conviene retirar sólo después de preservar una ruta de migración documentada.
- **Verificado**: comentarios del cliente dicen que una API remota futura funcionaría gracias a `credentials`, pero la URL sigue fijada a `/api`.
- **Verificado**: el error de red del cliente nombra localhost aunque la petición pueda hacerse a cualquier origen/proxy.
- **Verificado**: `PUBLIC_ORIGIN` en Compose significa realmente “origen permitido del frontend”; el backend usa el nombre `FRONTEND_ORIGIN`.
- **Verificado**: la CSP de Nginx limita `connect-src` a `'self'`, válida para el frontend servido por el propio Nginx, pero no representa la futura política de Cloudflare Pages con API en otro origen.

## 11. Recomendaciones

### Cambios seguros en este trabajo

1. Añadir una variable de build `VITE_API_BASE_URL`, normalizada y vacía por defecto, manteniendo `/api` como comportamiento actual.
2. Incorporar `.env.development` sin dejar de aceptar `.env`, y documentar precedencia y uso.
3. Consolidar los ejemplos de variables en `.env.example`; mantener temporalmente compatibilidad/documentación para usuarios de `.env.production.example` antes de retirarlo.
4. Añadir healthcheck del backend y usarlo para ordenar el arranque de Nginx.
5. Añadir validaciones de build Docker/Compose a CI que no publiquen ni desplieguen.
6. Documentar desarrollo, producción, variables, build, CI y la futura conexión con Cloudflare sin crear recursos externos.

### Decisiones aplazadas

- **TODO de infraestructura**: definir dónde y cómo se ejecutará `cloudflared` (host, contenedor del mismo Compose u otro stack). Esto determina la red confiable, el origen del tunnel y el valor final de `TRUST_PROXY_HOPS`.
- **TODO de operaciones**: definir almacenamiento y retención de backups de PostgreSQL y `content_data`, además de una prueba de restauración.
- **TODO de entrega**: elegir registry, estrategia de tags y rollback antes del deploy automático.
- **TODO de Cloudflare Pages**: configurar en una fase posterior `VITE_API_BASE_URL=https://api.xpansive.org`, headers de seguridad (incluido `connect-src`) y fallback SPA en la plataforma.

No se ha inferido ni documentado como hecho ningún VPS, túnel, dominio activo, certificado, secreto de GitHub o despliegue existente porque el repositorio no aporta esa información.
