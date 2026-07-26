# Phoenix-Knowledge

Plataforma colaborativa para modelar, verificar y explorar el conocimiento
tecnico como un grafo de conceptos interconectados.

Cada concepto existe una sola vez, las relaciones entre ellos son semanticas y
tipadas, y nada entra en el grafo publicado sin pasar por propuesta, validacion
automatica y revision humana.

> Estado: **MVP completo (fase 6)**. Backend con conceptos, relaciones y el
> motor de validacion; frontend con selector de usuario, vista articulo, mapa
> interactivo y el flujo de propuestas. Las fases y su alcance estan en
> [CLAUDE.md](CLAUDE.md); lo que queda fuera del MVP, mas abajo.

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

Hacen falta **dos procesos**, cada uno en su terminal:

```bash
npm run dev        # API en http://localhost:3001
npm run web        # interfaz en http://localhost:5173
```

Y abre <http://localhost:5173>. El frontend habla con la API por un proxy de
Vite, asi que pide siempre a `/api` y no depende de CORS.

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
| `npm run web` | Arranca la interfaz (necesita la API en marcha) |
| `npm run build` | Compila backend y frontend (`frontend/dist`) |
| `npm run db:check` | Comprueba que las restricciones del DDL siguen saltando |
| `npm test` | Tests de backend (necesita Postgres) y de frontend |
| `npm run test:web` | Solo los del frontend: no necesitan base de datos |
| `npm run typecheck` | `tsc --noEmit` en los dos workspaces |
| `npm run lint` | ESLint sobre todo el repo |
| `npm run check` | lint + typecheck + tests. Lo que conviene pasar antes de commitear |

Los tests del backend usan su propia base, `phoenix_knowledge_test`, que se crea
y migra sola. No tocan los datos de desarrollo.

### Integracion continua

[`.github/workflows/check.yml`](.github/workflows/check.yml) corre en cada push
y cada pull request lo mismo que `npm run check`, mas lo que necesita base de
datos: migraciones, garantias del esquema y el seed. Levanta Postgres 16 como
servicio en el mismo puerto 5433 que `docker-compose`, para que las URLs por
defecto del proyecto valgan sin configurar nada.

El seed no es un paso decorativo: es la unica prueba de que el dominio sembrado
sigue pasando las reglas de validacion del motor.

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
├── db/
│   ├── migrations/      # SQL plano y numerado
│   └── checks/          # garantías del esquema (npm run db:check)
└── frontend/
    ├── src/
    │   ├── api/         # cliente HTTP tipado
    │   ├── views/       # ArticleView, GraphMapView, OverviewView, propuestas
    │   ├── components/  # UserSwitcher, Connection, ConceptIndex, ErrorNotice
    │   ├── router.ts    # router propio sobre el hash
    │   └── relationStyle.ts  # lenguaje visual de los tipos de relación
    └── test/            # lógica pura: router, estilos, traducción de errores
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

Ejecuta [db/checks/schema_guarantees.sql](db/checks/schema_guarantees.sql): 25
comprobaciones que intentan violar cada restriccion del DDL y verifican que
salta. Cubre los triggers de coherencia de dominio y de coherencia del `head`,
las FKs compuestas de `*_head`, los indices unicos parciales (incluida "una sola
version publicada por entidad") y los `CHECK` de estado y evidencia.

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
| GET | `/api/domains/:code/relations` | Aristas vigentes (`type`, `concept`, `status`) |
| GET | `/api/domains/:code/relations/:id` | Version vigente de una arista |
| GET | `/api/domains/:code/relations/:id/versions` | Historia de la arista |
| GET | `/api/domains/:code/graph` | Nodos + aristas para la vista mapa |
| GET | `/api/domains/:code/events` | Log de eventos del grafo |
| GET | `/api/validation-rules` | Reglas de validacion activas |
| POST | `/api/proposals` | Abre una propuesta y la valida al instante |
| GET | `/api/proposals` | Lista propuestas (`status`, `kind`, `author`) |
| GET | `/api/proposals/:id` | Detalle con revisiones e informe |
| PATCH | `/api/proposals/:id` | El autor corrige el payload y se revalida |
| POST | `/api/proposals/:id/validate` | Revalida contra el estado actual |
| POST | `/api/proposals/:id/reviews` | Aprueba / pide cambios / rechaza |
| POST | `/api/proposals/:id/merge` | Fusiona: version + head + evento |

### Los errores tienen un solo sobre

Todo error responde igual, venga de una regla del motor, del enrutador o del
parser del cuerpo:

```json
{ "error": { "code": "conflict", "message": "...", "details": { } } }
```

| Codigo | HTTP | Cuando |
| --- | --- | --- |
| `bad_request` | 400 | La peticion no tiene la forma esperada |
| `unauthorized` | 401 | Falta `X-User-Id` o no corresponde a un usuario |
| `forbidden` | 403 | El rol no permite la accion |
| `not_found` | 404 | El recurso no existe |
| `conflict` | 409 | Choca con el estado actual del grafo |
| `validation_blocked` | 422 | La validacion bloquea el avance |
| `internal_error` | 500 | Fallo no previsto, sin detalles hacia fuera |

**Solo el 422 lleva carga util**: `details.report` con el informe que bloqueo el
paso. El resto usa `details` para contexto suelto (el nombre de la restriccion
que salto, el estado en el que estaba la propuesta) y nunca para datos que
merezca la pena leer como respuesta.

Un cliente que tuviera que distinguir sobres segun por donde fallo la peticion
acabaria tratando los errores como texto libre. Por eso hay un unico manejador
que los serializa, y un test —`backend/test/errorContract.test.ts`— que
comprueba la forma para cada codigo.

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

### Y lo mismo para una relacion

```bash
# 1. ana propone la arista. Se identifica por el trio, no por un UUID.
R=$(curl -s -X POST $API/proposals -H 'Content-Type: application/json' -H "X-User-Id: $ANA" -d '{
  "kind": "create_relation",
  "payload": {
    "domain": "cs", "sourceSlug": "quic", "relationType": "requires", "targetSlug": "udp",
    "evidence": [{ "source": {
      "title": "RFC 9000: QUIC", "url": "https://www.rfc-editor.org/rfc/rfc9000", "sourceType": "rfc"
    }}]
  }}' | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)

curl -s -X POST $API/proposals/$R/reviews -H 'Content-Type: application/json' \
     -H "X-User-Id: $CARLA" -d '{"decision":"approve"}'
curl -s -X POST $API/proposals/$R/merge -H "X-User-Id: $CARLA"

# 2. reclasificarla: "esto es uses, no requires"
curl -s -X POST $API/proposals -H 'Content-Type: application/json' -H "X-User-Id: $ANA" -d '{
  "kind": "edit_relation", "domain": "cs",
  "target": { "sourceSlug": "quic", "relationType": "requires", "targetSlug": "udp" },
  "payload": { "relationType": "uses" }}'

# 3. el articulo de UDP ya la ve por el otro lado, con la etiqueta inversa
curl -s $API/domains/cs/concepts/udp     # -> "Es requerido por QUIC"

# 4. y el mapa entero, en una sola peticion
curl -s $API/domains/cs/graph
```

### Que se puede editar de una relacion, y que no

Una version de relacion solo tiene origen, destino, tipo y estado.

**Los extremos no se editan.** Son el sujeto de la afirmacion: cambiar
"QUIC requiere UDP" por "QUIC requiere IP" no es corregir esa afirmacion, es
hacer otra distinta. La forma honesta de expresarlo es deprecar la primera y
crear la segunda, para que la historia lo cuente. Intentarlo da **400**.

**El tipo si se edita.** "Esto es `uses`, no `requires`" es una reclasificacion
legitima de la misma afirmacion sobre los mismos conceptos.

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
| `concept_deprecate_has_no_relations` | error | No se depreca un concepto con aristas publicadas incidentes |

Activas para relaciones (resolubilidad):

| Regla | Severidad | Que comprueba |
| --- | --- | --- |
| `relation_endpoints_usable` | error | Los extremos existen, estan vigentes y no deprecados |
| `relation_type_resolvable` | error | El tipo existe y es del dominio o generico |
| `relation_target_editable` | error | La relacion objetivo existe y no esta deprecada |
| `relation_edit_is_a_change` | error | La reclasificacion cambia el tipo de verdad |
| `relation_evidence_sources_exist` | error | Las fuentes referenciadas por id existen |
| `relation_has_evidence` | warning | La arista quedaria sin respaldo (principio 3) |

Las reglas se ejecutan en ese orden a proposito: primero resolubilidad, despues
las de grafo. Si un extremo no existe, el autor ve ese error arriba y no una
cascada de reglas de grafo que no pudieron comprobarse.

### Las seis reglas core de la seccion 5

| # | Enunciado | Regla | Severidad |
| --- | --- | --- | --- |
| 1 | Duplicado | `relation_not_duplicated` | error |
| 2 | Auto-relacion | `relation_not_self` (+ 400 al parsear) | error |
| 3 | Ciclo ilegal | `relation_no_illegal_cycle` | error |
| 4 | Cardinalidad one-to-one | `relation_respects_cardinality` | error |
| 5 | Huerfano | `relation_endpoints_usable` + `concept_deprecate_has_no_relations` | error |
| 6 | Coherencia de dominio | `relation_domain_coherent` | error |

**Las reglas 3 y 4 son las unicas sin ninguna red en la base de datos.** Nada en
el DDL impide un ciclo ni una violacion de one-to-one; solo existen aqui. Las
demas tienen indice o trigger detras, pero se comprueban igual para avisar al
autor al proponer en vez de dejarle descubrirlo al fusionar.

#### Ciclos: se devuelve el ciclo concreto

La comprobacion es una busqueda de alcanzabilidad con un CTE recursivo: si desde
el destino ya se puede volver al origen siguiendo aristas **vigentes del mismo
tipo**, anadir la arista cierra el ciclo. El `path` que devuelve el CTE es el
ciclo, y se le muestra al revisor en vez de un "hay un ciclo" a secas.

```
$ proponer "ip requires http"     # ya existe http -> tcp -> ip
[error] relation_no_illegal_cycle
  La relacion cerraria un ciclo en "requires", que no admite ciclos:
  ip -> http -> tcp -> ip.
```

Al reclasificar, la propia arista sale del subgrafo antes de comprobar: la
version que hoy ocupa el grafo va a ser sustituida por la propuesta.

#### Duplicado: tambien la inversa de un tipo simetrico

Para un tipo con `is_symmetric`, "A compares_with B" y "B compares_with A" son
**la misma afirmacion**. Declararlas las dos duplicaria un solo hecho y dibujaria
dos aristas en el mapa. El indice unico no puede verlo porque compara la tupla
literal, asi que la regla comprueba tambien la direccion contraria.

#### Hueco conocido

`cardinality = 'one-to-many'` **no se comprueba**. La seccion 5 solo pide
one-to-one, y decidir de que lado cae el limite es una eleccion de modelado que
conviene acordar antes de codificarla. Hoy un tipo `one-to-many` se comporta como
`many-to-many`.

## Estados de una version

| Estado | Significado |
| --- | --- |
| `draft` | Borrador, nunca publicado |
| `in_review` | En revision |
| `published` | Version **vigente**, la que apunta `*_head` |
| `superseded` | Fue publicada y una version posterior la sustituyo |
| `deprecated` | La entidad ya no esta vigente conceptualmente |
| `rejected` | Version que nunca se acepto |

La misma semantica vale para conceptos, relaciones y rutas, para que `published`
no signifique cosas distintas segun la entidad.

**`published` significa vigente, no "lo estuvo alguna vez".** Esa distincion es
la razon de que exista `superseded`: mientras las versiones superadas seguian
marcadas como publicadas, los indices unicos parciales reservaban su hueco para
siempre, y era imposible anadir una fuente a una relacion, volver a un tipo ya
usado o recrear una arista deprecada. Ver
[db/migrations/0002_superseded_status.sql](db/migrations/0002_superseded_status.sql).

**La inmutabilidad es de contenido, no de estado.** El nombre, el cuerpo o los
extremos de una version nunca cambian. Su estado editorial si evoluciona
(`published` -> `superseded`), y `graph_event` conserva la auditoria de cada paso.

### Orden del merge

Todo merge que sustituye una version hace, en la misma transaccion:

1. Bloquear el `head` de la entidad.
2. Pasar la version vigente de `published` a `superseded`.
3. Insertar la version nueva como `published` (o `deprecated`).
4. Mover el `head`.
5. Anotar el `graph_event`.

El paso 2 va antes del 3 a proposito: los indices `uniq_published_*_version`
solo admiten una version publicada por entidad, asi que invertir el orden lo
para la base de datos en vez de dejar dos vigentes. Y un trigger impide que el
`head` apunte a una version `superseded` o a un borrador.

Ver [backend/src/engine/versionTransition.ts](backend/src/engine/versionTransition.ts).

### Deprecar un concepto con aristas vivas

**No hay cascada automatica.** Deprecar en cascada decidiria por el autor que
aristas sobran, y esa es justo la clase de decision que el flujo de revision
existe para no tomar sola.

La regla `concept_deprecate_has_no_relations` bloquea la propuesta y devuelve la
lista de aristas que hay que deprecar primero, tanto en el mensaje como
estructurada en `context.relations`, para que la UI pueda ofrecer la accion sin
parsear texto.

## La interfaz

Tres vistas sobre la misma fuente de datos, en <http://localhost:5173>.

| Ruta | Que es |
| --- | --- |
| `#/cs` | Portada del dominio: cifras y log de eventos |
| `#/cs/tcp` | Vista articulo de un concepto |
| `#/cs/mapa` | Mapa interactivo del grafo |
| `#/cs/propuestas` | Todas las propuestas, filtrables por estado |
| `#/cs/propuestas/<id>` | Detalle: informe de validacion, payload, revision |
| `#/cs/nuevo` | Proponer un concepto |
| `#/cs/tcp/editar` | Proponer una edicion |
| `#/cs/tcp/conectar` | Conectar con otro concepto |
| `#/cs/tcp/deprecar` | Proponer deprecarlo |

Las rutas siguen la identidad publica del modelo: `#/cs/tcp` usa el slug estable
del concepto, que es fijo de por vida.

### El lenguaje visual de las relaciones

Es la pieza que une las dos vistas. El trazo con que se dibuja una arista no
decora: **codifica la politica del tipo**, que es informacion que el backend ya
publica en `/relation-types`.

| Rasgo | Significa |
| --- | --- |
| Color | El tipo de relacion, repartido por orden alfabetico dentro del dominio |
| Linea continua | `allow_cycles = false`: la dependencia es estricta y aciclica |
| Linea a trazos | `allow_cycles = true`: admite ir y volver |
| Sin punta de flecha | `is_symmetric`: la relacion no tiene direccion |
| Trazo grueso | `cardinality = one-to-one`: el vinculo es exclusivo |

El color **no se asigna por codigo**: se reparte por el orden alfabetico del tipo
dentro del dominio. Asi el frontend tampoco sabe que existe "requires", y un
dominio nuevo recibe una paleta coherente sin tocar codigo.

En la vista articulo cada conexion se dibuja con su cable real, y una arista
entrante se etiqueta con el verbo del tipo **inverso**: el articulo de UDP dice
"Es requerido por QUIC" sin que exista una segunda arista. Para eso esta
`inverse_type_id` en el modelo.

### Decision: Cytoscape.js, no react-flow

El problema aqui es el **layout**: nadie va a colocar 22 nodos a mano, y
Cytoscape trae algoritmos de disposicion dirigidos por fuerzas de serie.
react-flow es excelente cuando las posiciones las pone el usuario o las calcula
tu codigo, pero para un grafo generado habria que anadir dagre o elkjs
igualmente, y acabariamos con dos dependencias en vez de una.

### El flujo de colaboracion, en pantalla

Todo cambio pasa por una propuesta. Desde el articulo de un concepto se puede
editar, conectarlo con otro o deprecarlo; desde el indice, proponer uno nuevo.
Al enviarla, el motor la valida y la respuesta lleva ya el informe.

**El informe de validacion es la pieza central.** Un error bloquea la revision y
el merge; un aviso solo se le ensena al revisor. Algunas reglas devuelven
contexto estructurado que vale mas que el mensaje, y se rinde aparte:

```
BLOQUEA  relation_no_illegal_cycle
La relacion cerraria un ciclo en "requires", que no admite ciclos:
ip -> http -> tcp -> ip.
   ip → http → tcp → ip
```

Igual con la lista de aristas que hay que deprecar antes de retirar un concepto.

### El selector de usuario

Manda `X-User-Id` en cada peticion, y de el depende lo que se puede hacer:

| Usuario | Puede |
| --- | --- |
| `ana`, `bruno` (contribuyen) | Abrir propuestas |
| `carla` (revisa) | Ademas revisar y fusionar |
| `0x-unkwn0wn` (admin) | Todo, salvo revisar lo suyo |

**Los permisos no se calculan en el cliente.** El servidor devuelve `canReview`,
`canMerge` y `canEditPayload` ya resueltos, y la interfaz obedece. Replicar las
reglas en el frontend seria la forma segura de que acabaran discrepando.

Cuando una accion no esta disponible **se dice por que** en vez de esconder el
boton: que nadie apruebe su propia propuesta, o que un error de validacion
bloquee aprobar pero no rechazar, son reglas del modelo y merecen explicarse.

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

Todo el contenido sembrado se atribuye a **`0x-unkwn0wn`**, y sus propuestas
llevan `payload.origin = "seed"`. Es la unica forma de distinguir el punto de
partida de lo que se anada despues, porque ambos viven en las mismas tablas:
el grafo evoluciona **desde** el seed, no junto a el.

Usuarios de prueba (no hay login real en el MVP; el frontend elegira "actuar
como" uno de ellos y lo enviara en la cabecera `X-User-Id`):

| Usuario | Rol |
| --- | --- |
| `ana` | contributor |
| `bruno` | contributor |
| `carla` | reviewer |
| `0x-unkwn0wn` | admin |
