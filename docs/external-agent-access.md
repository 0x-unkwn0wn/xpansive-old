# Acceso externo para agentes

## Arquitectura canónica

La arquitectura soportada es un único origen público:

```text
Internet -> Cloudflare -> Tunnel -> 127.0.0.1:18080 (Nginx)
                                      |- SPA y archivos públicos
                                      `- /api y /api/* -> backend:3001
```

El puerto de Express no se publica. Nginx decide antes del fallback SPA qué
peticiones son archivos públicos o API. `www.xpansive.org` redirige con 308 a
`https://xpansive.org$request_uri`, conservando ruta y query.

## URLs públicas

- `https://xpansive.org/llms.txt`
- `https://xpansive.org/robots.txt`
- `https://xpansive.org/api`
- `https://xpansive.org/api/openapi.json`
- `https://xpansive.org/api/v1/agent`
- `https://xpansive.org/api/v1/agent/spaces`
- `https://xpansive.org/api/v1/agent/spaces/:code`
- `https://xpansive.org/api/v1/agent/areas`
- `https://xpansive.org/api/v1/agent/areas/:code`
- `https://xpansive.org/api/v1/agent/concepts/:id`
- `https://xpansive.org/api/v1/agent/concepts/:id/context`
- `https://xpansive.org/api/v1/agent/concepts/:id/relations`
- `https://xpansive.org/api/v1/agent/concepts/:id/routes`
- `https://xpansive.org/api/v1/agent/routes?area=:code`
- `https://xpansive.org/api/v1/agent/routes/:slug`
- `https://xpansive.org/api/v1/agent/search?q=:query`
- `POST https://xpansive.org/api/v1/agent/graph/explore`
- `POST https://xpansive.org/api/v1/agent/learning-path`

MCP no tiene URL pública: `backend/src/mcp/server.ts` implementa transporte
local `stdio`. Convertirlo en HTTP remoto requiere un diseño separado de
sesiones, autenticación, límites y aislamiento; no forma parte de este gateway.

## Configuración externa de Cloudflare

DNS, Tunnel, Pages, WAF y AI Crawl Control no están versionados. En producción
debe existir una ruta publicada del Tunnel para `xpansive.org` hacia
`http://127.0.0.1:18080`. No se debe mantener el apex conectado a Pages y sólo
`api.xpansive.org` al Tunnel: esa división hace que `/api/*` caiga en el HTML de
la SPA. Los `_redirects` de Pages no pueden hacer proxy transparente hacia un
dominio externo.

Comprobar en Cloudflare:

1. `xpansive.org` y `api.xpansive.org` llegan al mismo servicio del Tunnel. El
   apex es canónico; el subdominio API queda como compatibilidad.
2. `www` usa un Redirect Rule 308 a `https://xpansive.org${uri}` conservando la
   query, o llega a Nginx para aplicar su regla equivalente.
3. WAF/Bot: no aplicar Managed Challenge a `/llms.txt`, `/robots.txt`,
   `/api/openapi.json` ni `/api/v1/agent/*`. Mantener reglas administradas y
   protección DDoS; usar bloqueo o `429`, no challenges HTML, para abuso de API.
4. Rate limiting: complementar el límite de aplicación con una regla por IP
   sobre `/api/v1/agent/*`. No cachear respuestas con cookie o Authorization.
5. Caché: respetar `Cache-Control` del origen para descubrimiento y GET públicos;
   excluir `/api/auth/*`, `/api/proposals*` y `/api/admin/*` de caché compartida.
6. AI Crawl Control: la política gestionada observada añade `Disallow: /` para
   GPTBot, ClaudeBot y otros. Si se desea descubrimiento por esos crawlers,
   marcarlos como Allow y desactivar la inserción gestionada incompatible. La
   decisión sobre entrenamiento puede seguir siendo `ai-train=no`; acceso de
   consulta y permiso de entrenamiento son decisiones distintas.

## Verificación posterior al despliegue

Ejecutar desde fuera del servidor, con `curl/8.0` y `Mozilla/5.0`, y exigir que
los recursos de texto/JSON no contengan `<!doctype html>`:

```bash
curl -i https://xpansive.org/llms.txt
curl -i https://xpansive.org/robots.txt
curl -i https://xpansive.org/api
curl -i https://xpansive.org/api/openapi.json
curl -i 'https://xpansive.org/api/v1/agent/search?q=DNS'
curl -i https://www.xpansive.org/llms.txt
```
