# Informe de rebranding a Xpansive

Fecha: 5 de agosto de 2026

## Alcance realizado

El producto pasa a identificarse públicamente como **Xpansive**, con dominio oficial **xpansive.org**. Se conservaron la arquitectura, la lógica de negocio, las APIs y los contratos existentes.

## Archivos modificados

- Metadatos del proyecto: `package.json`, `package-lock.json`, `backend/package.json`, `frontend/package.json`.
- Identidad de la API: `backend/src/api/app.ts`, `backend/src/api/openapi.ts`.
- Interfaz y contenido: `frontend/src/components/AppHeader.tsx`, `frontend/src/views/OverviewView.tsx`, `frontend/src/styles.css`.
- Metadatos web y SEO: `frontend/index.html`, `frontend/public/site.webmanifest`, `frontend/public/robots.txt`, `frontend/public/sitemap.xml`.
- Configuración pública: la documentación de despliegue usa `https://xpansive.org` como origen oficial.
- Documentación: `README.md`, `CLAUDE.md` y este informe.

## Recursos gráficos oficiales nuevos

- `frontend/public/brand/xpansive-mark.svg`: isotipo maestro en SVG.
- `frontend/public/favicon.svg` y `frontend/public/favicon.ico`: favicon moderno y compatible.
- `frontend/public/icons/icon-192.png` y `icon-512.png`: iconos PWA.
- `frontend/public/icons/icon-maskable-512.png`: icono PWA con zona segura.
- `frontend/public/icons/apple-touch-icon.png`: icono para dispositivos Apple.
- `frontend/public/social/xpansive-og.png`: tarjeta Open Graph/Twitter de 1200 × 630 px.

El isotipo muestra un nodo central y conexiones que se expanden en cuatro direcciones, con conexiones diagonales secundarias. Usa la paleta cian/menta existente y no se construye como dos trazos negros diagonales, por lo que mantiene una identidad distinta de X/Twitter.

## Referencias sustituidas

- `Phoenix-Knowledge` en títulos, cabecera, portada, documentación y comentarios de identidad visual.
- Nombre y ámbito de los paquetes privados: `xpansive`, `@xpansive/backend` y `@xpansive/frontend`.
- Nombre mostrado por la API y su documento OpenAPI: `Xpansive API`.
- URL pública anterior/de ejemplo por `https://xpansive.org`.
- Metadatos `title`, descripción, keywords, canonical, Open Graph, Twitter Card, PWA, Apple y datos estructurados `WebSite`.

## Elementos conservados por compatibilidad

- `phoenix_session`, claves `phoenix.*` de `localStorage` y el evento `phoenix:session-expired`: cambiarlos cerraría sesiones o perdería preferencias existentes.
- Variables `PHOENIX_BIND_ADDRESS` y `PHOENIX_HTTP_PORT`: forman parte de la interfaz operativa del despliegue actual.
- Usuarios, contraseñas, bases, volúmenes, contenedores y nombres Compose con `phoenix`: son identificadores persistentes; renombrarlos podría desconectar datos o romper entornos existentes.
- Marcadores internos `__PHOENIX_*__` del traductor y variables internas de Nginx: no son visibles y cambiarlos no aporta valor de marca.
- Correos locales del seed `@phoenix.local`: forman parte de datos de demostración ya establecidos; se mantienen para no modificar datos ni fixtures.
- El nombre físico de la carpeta del repositorio no se cambió porque queda fuera del contenido versionado y puede afectar rutas locales.

No había footer, plantillas de correo, splash screens ni service worker con branding que actualizar. Los recursos antiguos versionados fueron sustituidos únicamente cuando eran la versión oficial activa; el historial de Git conserva la versión anterior para migración o consulta.

## Posibles referencias pendientes

Las coincidencias restantes de `phoenix` corresponden a los identificadores de compatibilidad enumerados arriba. Antes de retirarlos haría falta una migración específica de cookies, almacenamiento local, variables de entorno, Compose y datos persistentes, fuera del alcance de este rebranding.

## Comandos ejecutados y validaciones

- `npm install --package-lock-only --ignore-scripts`: correcto; sincronizó el lockfile. NPM informó de una vulnerabilidad de severidad alta ya presente en el árbol de dependencias; no se aplicó `npm audit fix` porque implicaría cambios de dependencias ajenos al branding.
- `npm run contract:check`: correcto.
- `npm run lint`: correcto.
- `npm run typecheck`: correcto para backend y frontend.
- `npm run build`: correcto para backend y frontend. Vite emitió únicamente el aviso existente de un chunk superior a 500 kB.
- `npm run test:web`: correcto, 9 archivos y 81 tests superados.
- `npm run test:unit --workspace backend --`: correcto, 3 archivos y 12 tests superados.
- `npm test`: no finalizó dentro de 240 segundos; la suite completa del backend depende de la base de integración y no produjo salida antes del límite. Las suites unitarias y de frontend sí quedaron verificadas por separado.
- `npm run check`: no finalizó dentro de 60 segundos; sus fases `contract:check`, `lint` y `typecheck` se ejecutaron después por separado con resultado correcto, y los tests se detallan arriba.

Los PNG e ICO se derivaron localmente del concepto vectorial oficial y se inspeccionaron visualmente en tamaños de icono y tarjeta social.
