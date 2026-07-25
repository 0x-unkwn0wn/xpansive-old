# Phoenix-Knowledge

Plataforma colaborativa para modelar, verificar y explorar el conocimiento
tecnico como un grafo de conceptos interconectados.

Cada concepto existe una sola vez, las relaciones entre ellos son semanticas y
tipadas, y nada entra en el grafo publicado sin pasar por propuesta, validacion
automatica y revision humana.

> Estado: **Fase 2 completada** (esquema, seed del dominio `cs`, y API del motor
> de conceptos con el flujo propuesta -> validacion -> revision -> merge).
> Las relaciones llegan en la fase 3. Las fases y su alcance estan en
> [CLAUDE.md](CLAUDE.md).

## Requisitos

- Node.js 22+
- Docker (para Postgres 16)

## Arranque local

```bash
npm install                # instala backend y frontend (workspaces)
cp .env.example .env       # DATABASE_URL y PORT
npm run db:up              # levanta Postgres en localhost:5433
npm run migrate            # aplica db/migrations/*.sql
npm run seed               # siembra el dominio cs
npm run dev                # arranca la API en http://localhost:3001
```

Comprueba que responde:

```bash
curl http://localhost:3001/api/health
curl http://localhost:3001/api/domains/cs/concepts | head -c 400
```

Para empezar de cero en cualquier momento:

```bash
npm run db:reset           # destruye el volumen, migra y siembra otra vez
```

El puerto del host es **5433**, no 5432, para no chocar con un Postgres
instalado localmente.

## Scripts

| Comando | Que hace |
| --- | --- |
| `npm run db:up` | Levanta Postgres y espera a que este listo |
| `npm run db:down` | Para el contenedor (conserva los datos) |
| `npm run db:reset` | Borra el volumen, migra y siembra |
| `npm run migrate` | Aplica las migraciones pendientes |
| `npm run seed` | Siembra el dominio `cs` (`-- --reset` para resembrar) |
| `npm run dev` | Arranca la API con recarga en caliente |
| `npm run db:check` | Comprueba que las restricciones del DDL siguen saltando |
| `npm test` | Tests del backend (necesita Postgres levantado) |

Los tests usan su propia base, `phoenix_knowledge_test`, que se crea y migra
sola. No tocan los datos de desarrollo.

## Estructura

```
phoenix-knowledge/
├── backend/
│   └── src/
│       ├── engine/      # motor genérico: identidad, versión, propuesta, revisión
│       ├── domain/      # datos de dominio (solo el seed sabe qué es "Docker")
│       ├── validation/  # reglas core como funciones independientes + registro
│       ├── api/         # rutas Express y controladores
│       └── db/          # cliente pg, tipos Kysely, runner de migraciones
├── db/migrations/       # SQL plano y numerado
└── frontend/            # React + Vite (vista artículo y vista mapa)
```

La separacion motor / dominio es un principio de diseno, no una sugerencia: el
motor no debe saber que existe TCP. Hoy el unico fichero que conoce el dominio
de informatica es [backend/src/domain/seed/csDomain.ts](backend/src/domain/seed/csDomain.ts).

## Base de datos

El esquema esta en [db/migrations/0001_init.sql](db/migrations/0001_init.sql) y
se apoya deliberadamente en garantias de Postgres que un ORM no modela bien:
triggers de coherencia de dominio, indices unicos parciales y claves ajenas
compuestas. Por eso el acceso a datos es `pg` + [Kysely](https://kysely.dev)
sobre SQL propio, y no Prisma ni TypeORM.

### Comprobar las garantias

```bash
npm run db:check
```

Ejecuta [db/checks/schema_guarantees.sql](db/checks/schema_guarantees.sql): 19
comprobaciones que intentan violar cada restriccion del DDL y verifican que
salta. Cubre los triggers de coherencia de dominio, las FKs compuestas de
`*_head`, los indices unicos parciales y los `CHECK` de estado y evidencia.

No es un test de la aplicacion: verifica que la ultima linea de defensa esta
viva, para que tocar la migracion y romper un trigger no pase inadvertido. Es
autosuficiente (crea sus propios datos) y corre en una transaccion que se
deshace, asi que no toca lo sembrado.

### Migraciones

Runner propio y minimo ([backend/src/db/migrate.ts](backend/src/db/migrate.ts)):
cada `.sql` de `db/migrations/` se aplica una vez, en orden alfabetico, dentro de
su propia transaccion, y se guarda su checksum. Si editas una migracion ya
aplicada el runner falla en vez de ignorarlo: crea una nueva.

### Modelo, en una frase

La **identidad** de un concepto (`concept`, con su `slug` estable) esta separada
de su **contenido** (`concept_version`), y `concept_head` apunta a la version
vigente. Nunca se edita in-place: cada cambio aprobado crea una version nueva y
mueve el head. `graph_event` registra cada movimiento, asi que la historia del
dominio es reproducible.

## La API

Contrato completo en `GET /api/openapi.json` (OpenAPI 3.1). Resumen:

| Metodo | Ruta | Que hace |
| --- | --- | --- |
| GET | `/api/health` | Comprueba API y Postgres |
| GET | `/api/users` | Usuarios para el selector de "actuar como" |
| GET | `/api/domains` | Dominios registrados |
| GET | `/api/domains/:code/concepts` | Conceptos publicados (`q`, `kind`, `status`) |
| GET | `/api/domains/:code/concepts/:slug` | Version vigente con sus fuentes |
| GET | `/api/domains/:code/concepts/:slug/versions` | Historia completa |
| GET | `/api/domains/:code/concept-kinds` | Clasificaciones del dominio + genericas |
| GET | `/api/domains/:code/relation-types` | Tipos de relacion y su politica |
| GET | `/api/domains/:code/events` | Log de eventos del grafo |
| GET | `/api/validation-rules` | Reglas de validacion activas |
| POST | `/api/proposals` | Abre una propuesta y la valida al instante |
| GET | `/api/proposals` | Lista propuestas (`status`, `kind`, `author`) |
| GET | `/api/proposals/:id` | Detalle con revisiones e informe |
| PATCH | `/api/proposals/:id` | El autor corrige el payload y se revalida |
| POST | `/api/proposals/:id/validate` | Revalida contra el estado actual |
| POST | `/api/proposals/:id/reviews` | Aprueba / pide cambios / rechaza |
| POST | `/api/proposals/:id/merge` | Fusiona: version + head + evento |

### Autenticacion simulada

No hay login en el MVP. Coge un id de `GET /api/users` y mandalo en la cabecera
`X-User-Id`. El backend se lo cree, asi que **esta API no debe exponerse fuera
de local**: cualquiera puede declararse admin.

Leer es publico; escribir exige la cabecera.

### El flujo, de principio a fin

```bash
API=http://localhost:3001/api
ANA=$(curl -s $API/users | grep -o '"id":"[^"]*","username":"ana"' | cut -d'"' -f4)
CARLA=$(curl -s $API/users | grep -o '"id":"[^"]*","username":"carla"' | cut -d'"' -f4)

# 1. ana (contributor) propone un concepto nuevo. Se valida al crearse.
P=$(curl -s -X POST $API/proposals -H 'Content-Type: application/json' -H "X-User-Id: $ANA" -d '{
  "kind": "create_concept",
  "payload": {
    "domain": "cs", "slug": "quic", "name": "QUIC", "kind": "protocol",
    "summary": "Protocolo de transporte cifrado sobre UDP que multiplexa flujos sin bloqueo de cabeza de linea.",
    "evidence": [{ "source": {
      "title": "RFC 9000: QUIC", "url": "https://www.rfc-editor.org/rfc/rfc9000", "sourceType": "rfc"
    }}]
  }}' | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)

# 2. carla (reviewer) aprueba. ana no podria: nadie revisa lo suyo.
curl -s -X POST $API/proposals/$P/reviews -H 'Content-Type: application/json' \
     -H "X-User-Id: $CARLA" -d '{"decision":"approve"}'

# 3. carla fusiona. Aqui, y solo aqui, se escribe sobre el grafo publicado.
curl -s -X POST $API/proposals/$P/merge -H "X-User-Id: $CARLA"

# 4. el concepto ya existe, y el evento quedo en el log
curl -s $API/domains/cs/concepts/quic
curl -s "$API/domains/cs/events?limit=1"
```

### Que impide el motor

Comprobado con tests (`backend/test/conceptFlow.test.ts`), no solo por diseno:

- Un `contributor` no puede revisar ni fusionar → **403**.
- Nadie revisa ni fusiona su propia propuesta, **ni siendo admin** → 403.
- Escribir sin `X-User-Id` → **401**.
- Fusionar algo que no esta aprobado → **409**.
- Aprobar con errores de validacion → **409**. Rechazarlo si → no tiene sentido
  obligar a arreglar lo que se descarta.
- Cambiar el `slug` en una edicion → **400**: es la identidad publica.
- Editar un concepto deprecado → error de validacion.
- Fusionar cuando el grafo cambio desde la aprobacion → **422** con el informe.
  El merge revalida dentro de su transaccion; el informe guardado al aprobar
  solo informaba al revisor.

### Estados de una propuesta

```
open ──────────────► approved ──────► merged
 │  ▲                   │
 │  │                   └──► 422 si la revalidacion falla al fusionar
 │  └── changes_requested ◄── el revisor pide cambios
 │            │
 │            └── el autor actualiza el payload ──► vuelve a open y revalida
 └────────────────────► rejected
```

`open` significa "viva y esperando revision". Ser *revisable* se deriva del
informe (`errorCount === 0`), no de un estado aparte: dos fuentes para lo mismo
acabarian contradiciendose.

## Validacion

Cada regla es una funcion independiente en [backend/src/validation/rules/](backend/src/validation/rules/)
que recibe la propuesta resuelta contra el estado vigente y devuelve violaciones
con severidad. Un `error` bloquea revision y merge; un `warning` no bloquea pero
se le muestra al revisor.

Activas para conceptos (`GET /api/validation-rules`):

| Regla | Severidad | Que comprueba |
| --- | --- | --- |
| `concept_slug_available` | error | El slug no esta tomado en el dominio |
| `concept_kind_resolvable` | error | La clasificacion existe y es del dominio o generica |
| `concept_target_editable` | error | El objetivo existe, tiene head y no esta deprecado |
| `concept_edit_is_a_change` | error | La edicion cambia algo de verdad |
| `concept_evidence_sources_exist` | error | Las fuentes referenciadas por id existen |
| `concept_name_looks_duplicated` | warning | Nombre o alias ya usado (principio 1) |
| `concept_has_evidence` | warning | La version quedaria sin respaldo (principio 3) |

Las seis reglas core de relaciones (duplicado, auto-relacion, ciclo ilegal,
cardinalidad, huerfano, coherencia de dominio) entran en la fase 4, cuando
exista el flujo de propuestas de relacion.

## Datos sembrados

Dominio `cs` con 21 conceptos reales de informatica (redes, sistemas
operativos, contenedores, control de versiones) y 29 relaciones entre ellos,
todos publicados y respaldados por 17 fuentes (RFCs, documentacion oficial,
libros).

| Tipo de relacion | Aristas | Politica |
| --- | --- | --- |
| `requires` | 9 | aciclico, transitivo |
| `uses` | 10 | aciclico |
| `implements` | 4 | aciclico |
| `part_of` | 3 | aciclico, transitivo |
| `compares_with` | 2 | simetrico, admite ciclos |
| `succeeds` | 1 | aciclico, **one-to-one** |

Los tests de `backend/test/csDomain.test.ts` comprueban estas invariantes sin
necesidad de base de datos: son las mismas que aplicaran las reglas de
validacion de la fase 4 (duplicados, auto-relacion, ciclos, cardinalidad,
huerfanos).

El seed no escribe directamente sobre el grafo publicado: crea la propuesta
(ya `merged`), la version, el head y el evento, igual que hara la API. Asi el
estado inicial es indistinguible del que produce el flujo normal.

Usuarios de prueba (no hay login real en el MVP; el frontend elegira "actuar
como" uno de ellos y lo enviara en la cabecera `X-User-Id`):

| Usuario | Rol |
| --- | --- |
| `ana` | contributor |
| `bruno` | contributor |
| `carla` | reviewer |
| `diego` | admin |
