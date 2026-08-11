# Xpansive

Xpansive puede consumirse desde el frontend, mediante REST/OpenAPI y mediante MCP.
Consulta [la guía para software y agentes](docs/agents.md).

Xpansive permite buscar conocimiento publicado, seguir rutas editoriales y conservar localmente el estado `learning`/`understood` de sus conceptos sin abrir una cuenta. El progreso vive únicamente en el navegador; los análisis adaptativos del grafo son sugerencias complementarias y nunca sustituyen una ruta editorial.

Plataforma colaborativa para construir, verificar y explorar conocimiento técnico como un grafo versionado y respaldado por evidencia.

[![CI y despliegue](https://github.com/0x-unkwn0wn/xpansive/actions/workflows/check.yml/badge.svg)](https://github.com/0x-unkwn0wn/xpansive/actions/workflows/check.yml)
[![Node.js 22](https://img.shields.io/badge/Node.js-22-339933?logo=nodedotjs&logoColor=white)](package.json)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue.svg)](LICENSE)

## Qué es Xpansive

Xpansive modela cada concepto técnico una sola vez y lo conecta mediante relaciones semánticas tipadas. El contenido, las relaciones y las rutas de aprendizaje evolucionan por versiones: una propuesta se valida automáticamente, se somete a revisión humana y, al fusionarse, publica una versión nueva con su evento de auditoría.

La misma base de conocimiento se puede recorrer como artículos, mapa interactivo o rutas editoriales. El contenido canónico es español y el pipeline de traducción mantiene una versión inglesa con revisión de calidad y protección de correcciones humanas.

## Estado del proyecto

El repositorio contiene una aplicación funcional con API, interfaz web, autenticación por sesiones, roles, propuestas, revisión, grafo, rutas de aprendizaje, análisis derivados, administración, contenido ES/EN y despliegue continuo en contenedores. No se presenta como una fase histórica ni como “producción completa”: faltan una política automatizada de backup/restore y una estrategia formal de rollback.

## Demo / producción

El dominio configurado por el proyecto es [xpansive.org](https://xpansive.org). El repositorio demuestra que el despliegue está diseñado para ese origen, pero no garantiza desde aquí su disponibilidad pública.

## Características principales

- Identidad estable y versiones inmutables de conceptos, relaciones y rutas.
- Relaciones tipadas con semántica, cardinalidad, dirección e inversas.
- Fuentes y evidencia asociadas al conocimiento publicado.
- Propuestas con validación automática, revisión humana y merge transaccional.
- Espacios de conocimiento, áreas y rutas que reutilizan conceptos compartidos.
- Artículos, mapa interactivo, rutas editoriales y análisis derivados del grafo.
- Sesiones revocables y roles `contributor`, `reviewer` y `admin`.
- Contenido canónico en español y traducción inglesa persistente y auditable.

## Cómo funciona

```text
Concepto o relación
        ↓
     Propuesta
        ↓
Validación automática
        ↓
  Revisión humana
        ↓
       Merge
        ↓
   Nueva versión
        ↓
  Grafo publicado
```

```text
Knowledge Space → Areas → Learning Paths → Concepts
                                             ↕
                                      Typed Relations
```

## Arquitectura

El monorepo separa el motor genérico (`backend/src/engine`) del contenido de dominio (`backend/src/domain`). Express publica la API y el contrato OpenAPI; PostgreSQL conserva identidades, versiones, heads, propuestas, sesiones y eventos; los cuerpos Markdown viven en almacenamiento persistente; React/Vite sirve la interfaz; y el subsistema de traducción procesa trabajos persistentes. En producción, Nginx sirve la SPA y actúa como proxy de `/api`.

Consulta [Arquitectura](docs/architecture.md) para el modelo y las decisiones completas.

## Stack

| Capa | Tecnología |
| --- | --- |
| Runtime | Node.js 22, TypeScript 5.9 |
| Backend | Express 5, Kysely, `pg` |
| Frontend | React 19, Vite 7, Cytoscape.js |
| Datos | PostgreSQL 16, SQL versionado, Markdown externo |
| Tests | Vitest, Testing Library |
| Producción | Docker Compose, Nginx, Ollama, GitHub Actions |

## Quick Start

Requiere Node.js 22, npm 10.9+ y Docker con Compose.

```bash
npm ci
npm run db:up
npm run migrate
npm run seed
```

Inicia dos procesos:

```bash
npm run dev   # API: http://localhost:3001
npm run web   # web: http://localhost:5173
```

Crea tu configuración local no versionada desde `.env.example`:

```bash
cp .env.example .env.development
```

Revisa sus credenciales antes de compartir la base con otros equipos. El setup completo, las cuentas sembradas y la solución de problemas están en [Desarrollo](docs/development.md).

## Quality checks

```bash
npm run check
```

Comprueba que el cliente generado coincide con OpenAPI, ejecuta ESLint, typecheck, el catálogo i18n y las suites de backend y frontend. Los tests del backend necesitan PostgreSQL. CI añade build, migraciones, garantías del esquema y seed.

## Producción

Los pushes a `master` que superan CI construyen y despliegan el Compose de producción mediante un runner self-hosted. Consulta [Despliegue](docs/deployment.md) y [Operaciones](docs/operations.md).

## Documentación

| Documento | Contenido |
| --- | --- |
| [Arquitectura](docs/architecture.md) | Modelo, componentes y decisiones vigentes |
| [Base de datos](docs/database.md) | Migraciones, restricciones y persistencia |
| [Desarrollo](docs/development.md) | Instalación, scripts, tests y troubleshooting |
| [API](docs/api.md) | OpenAPI, autenticación y recursos principales |
| [Pipeline de traducción](docs/translation-pipeline.md) | Traducción ES/EN, calidad y operación |
| [Despliegue](docs/deployment.md) | CI/CD y topología de producción |
| [Operaciones](docs/operations.md) | Health, logs, backup, restore y rollback |
| [Revisión de seguridad](docs/security-review-2026-08.md) | Auditoría técnica fechada |

## Contribuir

Lee [CONTRIBUTING.md](CONTRIBUTING.md) antes de abrir una Pull Request.

## Seguridad

No publiques vulnerabilidades explotables como issues. Sigue [SECURITY.md](SECURITY.md).

## Licencia

Xpansive se distribuye bajo la [licencia MIT](LICENSE).
