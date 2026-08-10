# Desarrollo

## Requisitos

- Node.js `>=22 <23`.
- npm `>=10.9 <12` (el lockfile declara npm 10.9.8).
- Docker Engine o Docker Desktop con Compose v2.
- Git.

## Instalación

```bash
npm ci
npm run db:up
npm run migrate
npm run seed
```

Prepara un fichero local, ignorado por Git, y cambia sus credenciales si la base no está aislada en tu máquina:

```bash
cp .env.example .env.development
```

`.env` también está ignorado y tiene precedencia como override. No copies secretos a ficheros versionados.

Ejecuta la API y la web en terminales separadas:

```bash
npm run dev
npm run web
```

- API: <http://localhost:3001>
- OpenAPI: <http://localhost:3001/api/openapi.json>
- Health: <http://localhost:3001/api/health>
- Web: <http://localhost:5173>

Vite escucha en interfaces locales para permitir Tailscale y envía `/api` a `127.0.0.1:3001`.

## Workspaces

La raíz orquesta `backend` y `frontend` mediante npm workspaces. Ejecuta scripts desde la raíz salvo que estés depurando una tarea específica.

| Tarea | Comando |
| --- | --- |
| desarrollo API | `npm run dev` |
| desarrollo web | `npm run web` |
| build completo | `npm run build` |
| lint | `npm run lint` |
| typecheck | `npm run typecheck` |
| tests completos | `npm test` |
| solo frontend | `npm run test:web` |
| contrato OpenAPI | `npm run contract:check` |
| generar cliente | `npm run contract:generate` |
| suite de calidad | `npm run check` |

`npm run check` ejecuta contrato, lint, typecheck, i18n y tests. Los tests de integración del backend requieren PostgreSQL; su setup crea y migra `phoenix_knowledge_test`.

## Migraciones y seeds

Añade migraciones nuevas en `db/migrations` y nunca modifiques una aplicada. Ejecuta `npm run migrate` y `npm run db:check`. Los seeds están en `backend/src/domain/seed`; deben ser repetibles y respetar el mismo modelo de propuestas/versiones/eventos.

La contraseña de las cuentas locales sembradas es `phoenix-local-dev`, salvo que se defina `SEED_PASSWORD`. Producción exige una contraseña explícita para sembrar.

## Traducciones

```bash
npm run translate
npm run translate:watch
npm run translations:audit -- --locale=en
```

Ollama y LibreTranslate son servicios opcionales del perfil `translation`; consulta [translation-pipeline.md](translation-pipeline.md) antes de regenerar contenido, porque puede consumir recursos o una API pagada.

## Troubleshooting

- **Puerto 5433 ocupado:** detén la instancia conflictiva o ajusta Compose y `DATABASE_URL` conjuntamente.
- **API sin base:** espera a `npm run db:up`, comprueba `docker compose ps` y ejecuta migraciones.
- **Contrato desactualizado:** ejecuta `npm run contract:generate` y revisa el diff del cliente, no lo edites a mano.
- **Test backend bloqueado/fallido:** verifica que Docker y PostgreSQL estén disponibles y que el usuario pueda crear la base de test.
- **Ruta web da 404 en preview propio:** el servidor debe reenviar rutas desconocidas a `index.html`; Vite y Nginx ya lo hacen.
- **Migración con checksum distinto:** restaura el archivo aplicado y crea una migración nueva.
