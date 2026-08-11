# Acceso externo para agentes

## Arquitectura pública

El frontend y las interfaces estructuradas se publican en hosts separados:

```text
Internet -> Cloudflare Pages -> xpansive.org (SPA, llms.txt, robots.txt)
         `-> Cloudflare Tunnel -> api.xpansive.org -> 127.0.0.1:18080 (Nginx)
                                                     |- /api/* -> backend:3001
                                                     `- /mcp -> backend:3001
```

El puerto de Express no se publica. `www.xpansive.org` redirige al apex
conservando ruta y query. La API y MCP no dependen del fallback de Pages.

## URLs públicas

- `https://xpansive.org/llms.txt`
- `https://xpansive.org/robots.txt`
- `https://api.xpansive.org/api`
- `https://api.xpansive.org/api/openapi.json`
- `https://api.xpansive.org/api/v1/agent`
- `https://api.xpansive.org/api/v1/agent/spaces`
- `https://api.xpansive.org/api/v1/agent/spaces/:code`
- `https://api.xpansive.org/api/v1/agent/areas`
- `https://api.xpansive.org/api/v1/agent/areas/:code`
- `https://api.xpansive.org/api/v1/agent/concepts/:id`
- `https://api.xpansive.org/api/v1/agent/concepts/:id/context`
- `https://api.xpansive.org/api/v1/agent/concepts/:id/relations`
- `https://api.xpansive.org/api/v1/agent/concepts/:id/routes`
- `https://api.xpansive.org/api/v1/agent/routes?area=:code`
- `https://api.xpansive.org/api/v1/agent/routes/:slug`
- `https://api.xpansive.org/api/v1/agent/search?q=:query`
- `POST https://api.xpansive.org/api/v1/agent/graph/explore`
- `POST https://api.xpansive.org/api/v1/agent/learning-path`
- `POST https://api.xpansive.org/mcp` (MCP Streamable HTTP)

MCP remoto usa Streamable HTTP stateless en `api.xpansive.org`: las consultas son
públicas y las tools de colaboración reenvían un token personal al workflow REST.
También se conserva el transporte local `stdio` en `backend/src/mcp/server.ts`.
Nginx publica `/mcp` explícitamente, sin pasarlo por el fallback SPA.

## Configuración externa de Cloudflare

DNS, Tunnel, Pages, WAF y AI Crawl Control no están versionados. En producción
debe existir una ruta publicada del Tunnel para `api.xpansive.org` hacia el
servicio Nginx. Pages sirve sólo frontend y archivos estáticos; sus `_redirects`
no pueden hacer proxy transparente hacia un dominio externo.

Comprobar en Cloudflare:

1. `xpansive.org` permanece asociado al proyecto Pages y `api.xpansive.org`
   llega al servicio del Tunnel. No borrar ni intercambiar sus registros.
2. `www` usa un Redirect Rule 308 a `https://xpansive.org${uri}` conservando la
   query, o llega a Nginx para aplicar su regla equivalente.
3. WAF/Bot: no aplicar Managed Challenge a `/llms.txt`, `/robots.txt`,
   `/api/openapi.json`, `/api/v1/agent/*` ni `/mcp`. Mantener reglas administradas y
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
curl -i https://api.xpansive.org/api
curl -i https://api.xpansive.org/api/openapi.json
curl -i 'https://api.xpansive.org/api/v1/agent/search?q=DNS'
curl -i https://api.xpansive.org/mcp
curl -i https://www.xpansive.org/llms.txt
```
