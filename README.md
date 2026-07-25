# Phoenix-Knowledge

Plataforma colaborativa para modelar, verificar y explorar el conocimiento
tecnico como un grafo de conceptos interconectados.

Cada concepto existe una sola vez, las relaciones entre ellos son semanticas y
tipadas, y nada entra en el grafo publicado sin pasar por propuesta, validacion
automatica y revision humana.

> Estado: **Fase 1 completada** (esqueleto, esquema y seed del dominio `cs`).
> Las fases y su alcance estan en [CLAUDE.md](CLAUDE.md).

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
| `npm test` | Tests del backend |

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
