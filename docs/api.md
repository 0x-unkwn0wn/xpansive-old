# API

## Fuente de verdad

La API publica OpenAPI 3.1 en `GET /api/openapi.json`. Su definición mantenida está en `backend/src/api/openapi.ts`; `npm run contract:generate` genera los tipos del frontend y `npm run contract:check` detecta divergencias.

No mantengas aquí una copia exhaustiva de endpoints: consulta el documento servido por la versión que estés usando.

```bash
curl http://localhost:3001/api/openapi.json
```

## Convenciones

- Base local directa: `http://localhost:3001/api`.
- Desde el frontend: `/api` en el mismo origen mediante proxy.
- JSON para peticiones y respuestas de aplicación.
- Los errores usan `{ "error": { "code", "message", "details" } }`.
- Las listas usan filtros y paginación según el contrato OpenAPI.

## Autenticación y autorización

`POST /api/auth/login` acepta usuario o email y contraseña y crea una cookie de sesión HTTP-only. El cliente debe conservar credenciales; `POST /api/auth/logout` revoca la sesión y `GET /api/auth/me` devuelve el usuario actual.

La lectura del grafo es pública. Crear propuestas requiere cuenta; revisar/fusionar requiere `reviewer` o `admin` y nunca se permite revisar la propuesta propia; la administración requiere `admin`. Las capacidades efectivas vienen del servidor.

## Recursos principales

- `/health`: sonda pública de API y PostgreSQL.
- `/openapi.json`: contrato completo.
- `/auth/*`: sesión y contraseña.
- `/knowledge-spaces`, `/domains` y catálogos: organización del conocimiento.
- `/concepts`, `/relations`, `/graph` y `/events`: estado publicado e historia.
- `/domains/:code/routes` y `/routes/:slug`: rutas de aprendizaje.
- `/proposals/*`: crear, validar, rebase, revisar y fusionar cambios.
- `/admin/system-status` y `/admin/audit-log`: operación restringida a administradores.

## Cambiar el contrato

Modifica conjuntamente la ruta Express, OpenAPI y tests. Después:

```bash
npm run contract:generate
npm run contract:check
npm run typecheck
npm test
```

Revisa el diff de `frontend/src/api/generated.ts`; no lo ajustes manualmente para ocultar una incompatibilidad.
