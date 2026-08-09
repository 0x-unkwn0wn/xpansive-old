# Xpansive

Plataforma colaborativa para modelar, verificar y explorar el conocimiento
tecnico como un grafo de conceptos interconectados.

Cada concepto existe una sola vez, las relaciones entre ellos son semanticas y
tipadas, y nada entra en el grafo publicado sin pasar por propuesta, validacion
automatica y revision humana.

## Espacios de conocimiento

Xpansive organiza el contenido como `espacio de conocimiento → área → ruta`.
La migración `0024_knowledge_spaces.sql` crea únicamente `computer-science`
(**Computer Science**) y le asigna todas las áreas y conceptos existentes. Los
conceptos se comparten entre las áreas de su espacio, pero las relaciones y las
rutas no pueden mezclar conceptos de espacios diferentes. La administración
permite crear más espacios vacíos y añadirles áreas y conceptos en el futuro.

> Estado: **MVP completo (fase 6)**, mas cuentas reales (fase 7) y rutas de
> aprendizaje editoriales (fase 8), conceptos globales (fase 10) y rutas
> versionadas/revisadas (fase 11). Backend con conceptos, relaciones, motor de
> validacion y rutas; frontend con vista articulo, mapa interactivo, rutas y el
> flujo de propuestas. Las fases y su alcance estan en [CLAUDE.md](CLAUDE.md).

**Leer es publico; escribir exige cuenta.** Cualquiera puede consultar el grafo,
sin identificarse; las propuestas y la historia de versiones y eventos exigen
una cuenta. En la vista pública no aparece nada
que proponga cambiar el contenido. Proponer, revisar y fusionar exigen entrar.

## Requisitos

- Node.js 22+
- Docker (para Postgres 16)

## Arranque local

```bash
npm ci                     # instala backend y frontend desde el lockfile
npm run db:up              # levanta Postgres en 127.0.0.1:5433
npm run migrate            # aplica db/migrations/*.sql
npm run seed               # siembra el dominio cs (solo si la base esta vacia)
```

`.env.development` ya contiene los valores locales seguros. Crea un `.env`
ignorado sólo si necesitas sobrescribirlos. La guía completa de variables,
Docker, producción y CI está en [docs/deployment.md](docs/deployment.md).

> `npm run seed` **nunca destruye nada**. Si el catalogo principal ya existe lo
> conserva; ademas restaura de forma aditiva el dominio editorial `sec` y las
> rutas de seguridad que falten. Se puede repetir sin duplicar contenido.

Hacen falta **dos procesos**, cada uno en su terminal:

```bash
npm run dev        # API en http://localhost:3001
npm run web        # interfaz en http://localhost:5173
```

### Traduccion automatica

La interfaz permite elegir ES/EN. El espanol es el contenido editorial
canonico; cada merge crea un trabajo persistente para obtener la version
inglesa sin bloquear la publicacion ni modificar el original.

**Guia completa: [docs/translation-pipeline.md](docs/translation-pipeline.md).**

El worker traduce **una entidad entera por peticion**, con contexto: espacio,
area, concepto, clasificacion y conceptos vecinos, mas el glosario tecnico que
aparece en el texto y las traducciones humanas ya aprobadas. Que el titulo, el
resumen y el cuerpo viajen juntos es lo que evita que cada uno elija una
traduccion distinta del mismo termino. El codigo, las URLs y los enlaces
`[[slug]]` se protegen con marcadores; los protocolos y acronimos se declaran en
el prompt y se comprueba despues que sobrevivieron.

```bash
# Con contexto (recomendado): exporta ANTHROPIC_API_KEY
npm run translate:watch   # worker continuo
npm run translate         # una pasada y salir

# Sin clave, respaldo local sin coste (la primera descarga del modelo tarda)
npm run translator:up     # LibreTranslate en http://localhost:5000
```

Si no hay `ANTHROPIC_API_KEY`, el worker cae a LibreTranslate y lo avisa por el
log. Ese motor **no admite prompt, contexto ni glosario** —su API es
`{q, source, target}` y nada mas—, asi que el pipeline seguira protegiendo el
codigo y validando el resultado, pero la desambiguacion por contexto no ocurre.
Si el servicio no responde, los trabajos se reintentan con espera y la API sirve
el espanol como respaldo.

Despues de traducir corre una validacion determinista y barata (sin una segunda
llamada de IA): codigo preservado, protocolos vivos, numeros y versiones
intactos, Markdown razonable, longitud plausible y ausencia de español en el
ingles. Si algo falla, la traduccion se guarda como `needs_review` en vez de
publicarse en silencio.

**Una correccion humana nunca se sobrescribe**, ni por un job normal ni por una
regeneracion masiva, y la ficha lo dice. La proteccion es por campo: corregir el
nombre no congela el resumen ni el cuerpo.

```bash
npm run translations:audit -- --locale=en                  # informe, no escribe
npm run translations:regenerate -- --locale=en --dry-run   # que se regeneraria
npm run translations:regenerate -- --locale=en --limit=50  # por lotes
```

Y abre <http://localhost:5173>. El frontend habla con la API por un proxy de
Vite, asi que pide siempre a `/api` y no depende de CORS.

Desde otro dispositivo del mismo tailnet puede abrirse en
`http://<IP-o-hostname-Tailscale>:5173`. Vite escucha en la interfaz de
Tailscale y mantiene `/api` bajo el mismo origen mediante el proxy local.

Se entra desde la cabecera con cualquiera de las cuentas sembradas y la
contrasena **`phoenix-local-dev`** (ver [Cuentas y sesiones](#cuentas-y-sesiones)).
Sin entrar se ve todo el contenido, en solo lectura.

El seed crea rutas publicadas de informatica, ciberseguridad y bases de datos.
Las dos rutas de datos —**Fundamentos de bases de datos** y **De una consulta a
una transaccion**— estan en <http://localhost:5173/db/rutas>; las de
informatica, en <http://localhost:5173/cs/rutas>. Para crear o editar rutas entra como admin:
`0x-unkwn0wn` / `phoenix-local-dev`.

> Si vienes de una base creada antes de `0003_auth.sql`, sus cuentas se quedan
> sin contrasena y no pueden entrar: la migracion no puede inventarles una. Sin
> perder los datos:
>
> ```bash
> npm run set-password -- 0x-unkwn0wn phoenix-local-dev
> ```
>
Para empezar de cero en cualquier momento — y esta es la **unica** forma de
hacerlo, a proposito:

```bash
npm run db:reset           # reinicia contenido, conserva cuentas y vuelve a sembrar
```

El puerto del host es **5433**, no 5432, para no chocar con un Postgres
instalado localmente.

## Scripts

| Comando | Que hace |
| --- | --- |
| `npm run db:up` | Levanta Postgres y espera a que este listo |
| `npm run db:down` | Para el contenedor (conserva los datos) |
| `npm run db:reset` | Reinicia contenido y sesiones, conserva cuentas y contrasenas, y siembra |
| `npm run content:migrate` | Externaliza cuerpos legacy al almacén Markdown sin perder versiones |
| `npm run translator:up` | Arranca el traductor local ES/EN (perfil Docker opcional) |
| `npm run translate:watch` | Procesa continuamente la cola de traducciones |
| `npm run translate` | Procesa un lote de traducciones pendientes y sale |
| `npm run translations:audit` | Informe de traducciones sospechosas. No escribe ni gasta tokens |
| `npm run translations:regenerate` | Regenera traducciones automaticas. Admite `--dry-run` y `--limit` |
| `npm run migrate` | Aplica las migraciones pendientes |
| `npm run seed` | Siembra el dominio `cs` si la base esta vacia. Nunca borra nada |
| `npm run db:seed` | Alias de `npm run seed` |
| `npm run set-password` | Fija la contrasena de una cuenta: `-- ana una-contrasena-larga` |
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
xpansive/
├── backend/
│   └── src/
│       ├── engine/      # motor genérico: identidad, versión, propuesta, revisión, rutas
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
    │   ├── views/       # ArticleView, GraphMapView, OverviewView, rutas, propuestas
    │   ├── components/  # SessionPanel, Connection, ConceptIndex, ErrorNotice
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
triggers de coherencia del `head`, indices unicos parciales y claves ajenas
compuestas. Por eso el acceso a datos es `pg` + [Kysely](https://kysely.dev)
sobre SQL propio, y no Prisma ni TypeORM.

### Comprobar las garantias

```bash
npm run db:check
```

Ejecuta [db/checks/schema_guarantees.sql](db/checks/schema_guarantees.sql): 25
comprobaciones que intentan violar cada restriccion del DDL y verifican que
salta. Cubre la unicidad global de `slug`, `concept_kind.code` y
`relation_type.code`, el trigger de coherencia del `head`, las FKs compuestas de
`*_head`, los indices unicos parciales (incluida "una sola version publicada por
entidad") y los `CHECK` de estado y evidencia.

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

Las **rutas de aprendizaje** separan identidad (`learning_path`) de contenido
versionado (`learning_path_version` + `learning_path_head`). Sus bloques y usos
de conceptos pertenecen a una version completa: una propuesta publica
metadatos y estructura atomicamente. No hay progreso de usuario.

## La API

Contrato completo en `GET /api/openapi.json` (OpenAPI 3.1). Resumen:

| Metodo | Ruta | Que hace |
| --- | --- | --- |
| GET | `/api/health` | Comprueba API y Postgres |
| POST | `/api/auth/login` | Entra con usuario o email y contrasena |
| POST | `/api/auth/logout` | Cierra la sesion |
| GET | `/api/auth/me` | Quien eres, o `null` |
| POST | `/api/auth/password` | Cambia tu contrasena (cierra todas las sesiones) |
| GET | `/api/users` | Cuentas y roles. **Solo admin** |
| POST | `/api/users` | Crea una cuenta. **Solo admin** |
| GET | `/api/domains` | Dominios registrados |
| POST | `/api/domains` | Crea un dominio vacio. **Solo admin** |
| GET | `/api/concepts` | Catalogo publicado (`q`, `kind`, `status`, `usedByDomain`) |
| GET | `/api/concepts/:slug` | Version vigente, con sus fuentes y sus usos |
| GET | `/api/concepts/:slug/versions` | Historia completa |
| GET | `/api/concept-kinds` | Clasificaciones |
| POST | `/api/concept-kinds` | Declara una clasificacion. **Solo admin** |
| GET | `/api/relation-types` | Tipos de relacion y su politica |
| GET | `/api/relations` | Aristas vigentes (`type`, `concept`, `status`) |
| GET | `/api/relations/:id` | Version vigente de una arista |
| GET | `/api/relations/:id/versions` | Historia de la arista |
| GET | `/api/graph` | Nodos + aristas para la vista mapa |
| GET | `/api/events` | Log de eventos del grafo |
| GET | `/api/domains/:code/routes` | Rutas publicadas del dominio |
| GET | `/api/routes/:slug` | Detalle de una ruta con bloques y conceptos |
| POST/PATCH/PUT | `/api/routes...` | Escritura directa cerrada; las rutas cambian mediante propuestas |
| GET | `/api/validation-rules` | Reglas de validacion activas |
| POST | `/api/proposals` | Abre una propuesta y la valida al instante |
| GET | `/api/proposals` | Lista propuestas (`status`, `kind`, `author`) |
| GET | `/api/proposals/:id` | Detalle con revisiones e informe |
| PATCH | `/api/proposals/:id` | El autor corrige el payload y se revalida |
| POST | `/api/proposals/:id/validate` | Revalida contra el estado actual |
| POST | `/api/proposals/:id/rebase` | Reaplica el payload sobre la version vigente y revalida |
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
| `unauthorized` | 401 | No hay sesion, o las credenciales no valen |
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

### Rutas de aprendizaje

**Una ruta guia, no ensena.** Cada capa tiene una responsabilidad y no repite la
de al lado:

| Capa | Responde |
| --- | --- |
| Ruta | El recorrido: que se estudia y en que orden |
| Bloque | Por que toca estudiar estos conceptos ahora |
| Concepto | La explicacion tecnica, con sus fuentes y su historia |
| Grafo | Explorar relaciones fuera de la ruta |

Una ruta pertenece a un dominio y tiene `title`, `slug`, `description`, `status`
(`draft` o `published`) y una lista ordenada de bloques. Un bloque no es una
leccion ni un capitulo: es una introduccion editorial corta.

**Los conceptos que usa no son suyos.** Son globales, y el mismo TCP aparece en
las rutas de todas las areas que lo estudien. Lo unico que decide la ruta sobre
cada uno es el orden, el rol (`primary` / `support`), si es imprescindible y una
linea de `context` que responde "por que este concepto aqui". Anadirlo a una ruta
lo enlaza: nunca lo copia.

| Campo | Que es | Tope |
| --- | --- | --- |
| `title` | Como se llama el bloque | 180 |
| `intro` | Texto editorial: por que abrir estos conceptos ahora | 120 palabras |
| `concepts` | Conceptos principales y de apoyo | - |

Ejemplo de bloque:

```text
/cs/rutas/fundamentos-redes

  2   Elegir como viajar

  Una vez existe una forma de llegar al destino, toca decidir que
  clase de viaje necesita la aplicacion. No todas las conversaciones
  valoran lo mismo: algunas prefieren esperar para no perder nada;
  otras aceptan perdidas si eso mantiene el ritmo.

  CONCEPTOS PRINCIPALES
    TCP                                         Protocolo
    UDP                                         Protocolo
  APOYO
    IP                                          Protocolo

```

Regla editorial: si al leer el bloque el usuario ya ha aprendido el concepto,
el bloque contiene demasiado. El usuario debe necesitar abrir los conceptos para
aprender. La ruta solo debe preparar ese salto.

No hay progreso de usuario, recomendaciones, prerrequisitos automaticos, IA,
ramas, gamificacion, rutas personalizadas ni ejercicios corregidos. Tampoco
La ruta completa pasa por `create_path`/`edit_path`: validacion automatica,
revision humana y merge crean una version nueva y un evento.

Al abrir un concepto desde un bloque, la ficha muestra arriba una miga de pan —
`Fundamentos de redes › Transporte › TCP` — y nada mas. Los dos primeros saltos
vuelven a la ruta, y el del bloque cae en el bloque exacto. Ese hilo viaja en la
query (`/conceptos/tcp?dominio=cs&ruta=fundamentos-redes&bloque=2`),
asi que la URL canonica del concepto sigue siendo `/conceptos/tcp` y quitar la
query lleva al mismo sitio. El hilo lleva tambien el dominio, porque la ruta si
tiene uno y una ficha compartida no sabria a cual volver.

La interfaz esta en la pestana **Rutas** del dominio:

```text
http://localhost:5173/cs/rutas
```

El seed crea la ruta publicada `fundamentos-redes`. Para editar o crear rutas,
entra como `0x-unkwn0wn` con `phoenix-local-dev` y usa el boton **Nueva ruta** o
**Editar**. El editor reemplaza siempre la estructura completa de bloques y valida
que la ruta no este vacia, que ningun bloque quede sin conceptos, que cada bloque
tenga al menos un `primary`, que un concepto no se repita dentro del mismo bloque
y que la introduccion no supere 120 palabras.

El seed incluye ocho rutas publicadas: **Fundamentos de redes**, **De una URL a
una respuesta web**, **Como funciona un contenedor**, **Como funciona Git**,
**De Python a un proceso**, **El viaje de un paquete**, **Web moderna y
confianza** y **De Dockerfile a aplicacion**. Reutilizan un unico catalogo global
de conceptos: por ejemplo, sistema de ficheros aparece en Git, Python y
contenedores sin duplicar su contenido.

El vocabulario de relaciones tambien distingue responsabilidades concretas.
Ademas de dependencias, uso, implementacion, composicion, comparacion y sucesion,
el grafo expresa ejecucion (`runs_on`), produccion (`produces`), encapsulado
(`encapsulates`), proteccion (`secures`), exposicion de interfaces (`exposes`) y
alternativas (`alternative_to`). Los tipos dirigidos declaran su inversa para
que la interfaz pueda recorrerlos en ambos sentidos sin duplicar aristas.

### Cuentas y sesiones

Quien edita tiene cuenta y entra con contrasena. El servidor abre una sesion
(una fila en `user_session`) y devuelve una cookie:

- **httpOnly**: ningun script de la pagina puede leerla. Guardar el token en
  `localStorage` lo dejaria al alcance de cualquier script inyectado.
- **SameSite=Lax**: el navegador no la adjunta en peticiones POST nacidas en
  otro sitio. Esa es la defensa CSRF de esta API, y por eso no hay ademas un
  token anti-CSRF: sin cookie, la peticion falsificada llega como anonima.
- **Secure** cuando `COOKIE_SECURE=true`. Apagado en local, donde se sirve por
  HTTP y el navegador descartaria una cookie Secure.

La sesion dura una semana y se renueva sola mientras se usa. **Salir borra la
fila**, asi que el token deja de valer en la siguiente peticion — que es lo que
un JWT no permitiria sin montar una lista de revocacion.

Las contrasenas se guardan derivadas con **scrypt** (`node:crypto`, sin
dependencias), con sal por contrasena y los parametros dentro del propio hash
para poder endurecerlos sin invalidar lo ya guardado. El unico requisito es una
longitud minima de 10 caracteres: las reglas de composicion empujan a la gente
hacia contrasenas cortas y previsibles que ademas apunta en un papel.

**No hay registro publico**: las cuentas las crea un admin con `POST /api/users`.
El flujo de revision supone que detras de cada propuesta hay alguien conocido.

Las cuentas nuevas que crea el seed entran con `phoenix-local-dev` (cambiable
con `SEED_PASSWORD` antes de sembrar). `npm run db:reset` conserva todas las
cuentas y sus contrasenas.

**Con `NODE_ENV=production` el seed se niega a crear cuentas si `SEED_PASSWORD`
no esta declarada**, y sale con codigo 1. Esa contrasena por defecto esta escrita
en este README y en el repositorio, y una de las cuentas que siembra es
administradora: sin la guarda, sembrar un despliegue dejaba un admin con
credenciales publicadas. Peor aun, esa cuenta es la propietaria (`is_protected`
desde la 0022), asi que **ningun otro administrador podria cambiarle la
contrasena desde la aplicacion**. Si ya sembraste una base de produccion antes de
esta guarda, la salida es `npm run set-password -- <usuario> <contrasena-larga>`.

**El nombre de usuario y el email comparten espacio de nombres.** El login acepta
cualquiera de los dos, asi que la unicidad de ambos ignora mayusculas
(`uniq_app_user_*_ci`, migracion 0027) y un email tiene que tener forma de email.
Sin esas dos reglas, cualquiera con cuenta podia ponerse como email el nombre de
usuario de otra persona y dejarla sin poder entrar. Ver
[docs/security-review-2026-08.md](docs/security-review-2026-08.md).

Lo que **no** hay todavia, y se sabe: recuperar una contrasena olvidada por email
(hoy se hace con `npm run set-password`, desde la maquina), verificacion de
email, y cambiar el rol de una cuenta o desactivarla sin pasar por la vista de
administracion.

### El flujo, de principio a fin

`-c/-b` guarda y reenvia la cookie de sesion, igual que hace un navegador:

```bash
API=http://localhost:3001/api

# 0. ana entra. La cookie queda en ana.cookies.
curl -s -c ana.cookies -X POST $API/auth/login -H 'Content-Type: application/json' \
     -d '{"identifier":"ana","password":"phoenix-local-dev"}'
curl -s -c carla.cookies -X POST $API/auth/login -H 'Content-Type: application/json' \
     -d '{"identifier":"carla","password":"phoenix-local-dev"}'

# 1. ana (contributor) propone un concepto nuevo. Se valida al crearse.
P=$(curl -s -X POST $API/proposals -H 'Content-Type: application/json' -b ana.cookies -d '{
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
     -b carla.cookies -d '{"decision":"approve"}'

# 3. carla fusiona. Aqui, y solo aqui, se escribe sobre el grafo publicado.
curl -s -X POST $API/proposals/$P/merge -b carla.cookies

# 4. el concepto ya existe, y el evento quedo en el log. Sin cookie: leer es publico.
curl -s $API/domains/cs/concepts/quic
curl -s "$API/domains/cs/events?limit=1"
```

### Y lo mismo para una relacion

```bash
# 1. ana propone la arista. Se identifica por el trio, no por un UUID.
R=$(curl -s -X POST $API/proposals -H 'Content-Type: application/json' -b ana.cookies -d '{
  "kind": "create_relation",
  "payload": {
    "domain": "cs", "sourceSlug": "quic", "relationType": "requires", "targetSlug": "udp",
    "evidence": [{ "source": {
      "title": "RFC 9000: QUIC", "url": "https://www.rfc-editor.org/rfc/rfc9000", "sourceType": "rfc"
    }}]
  }}' | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)

curl -s -X POST $API/proposals/$R/reviews -H 'Content-Type: application/json' \
     -b carla.cookies -d '{"decision":"approve"}'
curl -s -X POST $API/proposals/$R/merge -b carla.cookies

# 2. reclasificarla: "esto es uses, no requires"
curl -s -X POST $API/proposals -H 'Content-Type: application/json' -b ana.cookies -d '{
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
- Escribir sin sesion → **401**. Leer sin sesion → **200**: son cosas distintas
  y se comprueban ruta a ruta en `backend/test/authFlow.test.ts`.
- Crear o listar cuentas sin ser admin → **403**.
- Fusionar algo que no esta aprobado → **409**.
- Aprobar con errores de validacion → **409**. Rechazarlo si → no tiene sentido
  obligar a arreglar lo que se descarta.
- Cambiar el `slug` en una edicion → **400**: es la identidad publica.
- Editar un concepto deprecado → error de validacion.
- Fusionar cuando el grafo cambio desde la aprobacion → **422** con el informe.
  El merge revalida dentro de su transaccion; el informe guardado al aprobar
  solo informaba al revisor.

### Estados de una propuesta

Cada edicion o deprecacion guarda `base_version_id`: la version vigente cuando
el autor abrio la propuesta. La API calcula un diff legible contra esa base y
compara la referencia con el `head` actual. Si difieren, la propuesta esta
obsoleta y no puede aprobarse ni fusionarse. El autor puede actualizar el
payload —lo que captura una base nueva— o usar `/rebase` para conservarlo,
reaplicarlo explicitamente y volver a validar. Las creaciones no tienen base.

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

### Relaciones entre dominios

Desde la migracion `0012`, una arista **puede** unir conceptos de dos dominios
distintos. Antes no podia: el trigger `check_relation_domain` exigia que los dos
extremos compartieran `domain_id`, y cada dominio era un grafo incomunicado que
obligaba a duplicar un concepto para poder decir algo sobre el desde otro sitio.

La condicion que ocupa el sitio de la que se retiro:

> Si los extremos pertenecen a dominios distintos, el tipo de relacion tiene que
> ser **generico del motor** (`relation_type.domain_id IS NULL`).

Un tipo propio de un dominio no significa nada fuera de el. Los genericos
(`requires`, `uses`, `implements`...) valen en cualquier parte.

El payload de `create_relation` acepta `sourceDomain` y `targetDomain`, ambos
opcionales y con `domain` por defecto, asi que los payloads anteriores siguen
significando exactamente lo mismo:

```json
{
  "kind": "create_relation",
  "payload": {
    "domain": "sec",
    "sourceSlug": "ataque-mitm",
    "relationType": "requires",
    "targetSlug": "tcp",
    "targetDomain": "cs"
  }
}
```

Efectos que conviene conocer:

- El merge **bloquea los dos dominios** y deja **un `graph_event` en cada uno**,
  con su propia numeracion densa. Cada dominio sigue siendo reconstruible desde
  su propio log.
- El listado y el mapa de un dominio incluyen las aristas que salen de el. En el
  mapa, el concepto del otro extremo aparece como **nodo frontera**: hueco y con
  borde punteado.
- La identidad de un nodo en el grafo pasa a ser `dominio/slug`.

**Hueco conocido:** la unicidad de slug sigue siendo `(domain_id, slug)`, asi que
`cs/tcp` y `sec/tcp` pueden coexistir como dos conceptos distintos. Sin jerarquia
de dominios no hay ambito en el que imponer unicidad global, de modo que el
principio 1 depende aqui de la disciplina editorial y no de un indice.

### Crear un dominio nuevo

Un dominio y sus clasificaciones **no pasan por el flujo de propuestas**: una
propuesta se valida *contra* un dominio, asi que el dominio tiene que existir
antes de que haya nada que proponer. Se dan de alta por administracion, igual
que las cuentas. Leerlos sigue siendo publico.

Desde la interfaz, como admin: **Administracion › Dominios**
(<http://localhost:5173/admin/dominios>). Las dos mitades estan en la misma
pantalla a proposito — un concepto no se puede publicar sin clasificacion, asi
que separarlas dejaria al admin con un dominio a medias sin decirle por que.

Un dominio nuevo **hereda cuatro clasificaciones genericas** del motor —
`abstract_concept`, `protocol`, `algorithm` y `tool`— y todos los tipos de
relacion genericos. Con eso ya puede publicar y conectarse con los dominios que
existan; lo que declara son las categorias que solo tienen sentido en el
(`vulnerability`, `attack`...). El reparto entre genericas y propias se decidio
en la migracion `0013`, que razona por que `operating_system` y `language` se
quedaron en `cs`.

Cuando hay mas de un dominio aparece un **selector en la cabecera**. Cambiar de
dominio lleva al indice del nuevo y no a la misma vista: un slug de concepto no
significa nada en otro dominio.

Lo mismo por API:

```bash
# 1. Entra como admin y guarda la cookie de sesion
curl -c cookies.txt -X POST http://localhost:3001/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"identifier":"0x-unkwn0wn","password":"phoenix-local-dev"}'

# 2. El dominio
curl -b cookies.txt -X POST http://localhost:3001/api/domains \
  -H 'Content-Type: application/json' \
  -d '{"code":"sec","name":"Ciberseguridad"}'

# 3. Las clasificaciones que sean SUYAS. Las genericas del motor
#    (abstract_concept, protocol, algorithm, tool) ya las hereda
for k in '{"code":"vulnerability","label":"Vulnerabilidad"}' \
         '{"code":"attack","label":"Ataque"}' \
         '{"code":"security_control","label":"Control de seguridad"}'; do
  curl -b cookies.txt -X POST http://localhost:3001/api/domains/sec/concept-kinds \
    -H 'Content-Type: application/json' -d "$k"
done
```

A partir de ahi el dominio esta vivo en <http://localhost:5173/areas/sec> y todo lo
demas es el flujo normal: se proponen conceptos, se revisan y se fusionan. El
dominio nuevo **hereda todos los tipos de relacion genericos** del motor, asi que
puede conectarse con `cs` desde el primer dia — el desplegable "Dominio del
destino" aparece solo en el formulario de conectar en cuanto existe mas de un
dominio.

Dos cosas que no hay, y son deliberadas: un dominio **no se borra ni se
renombra** (su codigo es la URL publica de todos sus conceptos, y otros dominios
pueden tener aristas apuntando dentro), y no hay endpoint para crear **tipos de
relacion propios** de un dominio: los genericos cubren el caso, y un tipo propio
no puede cruzar dominios, asi que declararlo es una decision de modelado que
conviene acordar antes y no una de fontaneria.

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
| `/areas/cs` | Portada del dominio: cifras y rutas destacadas |
| `/conceptos/tcp` | Vista articulo de un concepto |
| `/mapa` | Mapa interactivo del grafo |
| `/cs/rutas` | Rutas publicadas del dominio |
| `/cs/rutas/fundamentos-redes` | Una ruta: sus bloques y transiciones |
| `/propuestas` | Todas las propuestas, filtrables por estado |
| `/propuestas/<id>` | Detalle: informe de validacion, payload, revision |
| `/conceptos/nuevo` | Proponer un concepto |
| `/conceptos/tcp/editar` | Proponer una edicion |
| `/conceptos/tcp/conectar` | Conectar con otro concepto |
| `/conceptos/tcp/deprecar` | Proponer deprecarlo |
| `/admin/usuarios` | Cuentas y roles. **Solo admin** |
| `/admin/dominios` | Dominios y sus clasificaciones. **Solo admin** |

Las rutas siguen la identidad publica del modelo: `/conceptos/tcp` usa el slug estable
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

### Lo que ve quien no ha entrado

La vista anonima no es una version recortada: es la plataforma entera menos las
acciones. Se lee el articulo completo — conexiones, fuentes, historia —, el mapa
y **las propuestas, con su informe de validacion y quien las reviso**. Eso
ultimo a proposito: el principio 3 dice que nada se publica sin revision, y esa
afirmacion solo es creible si se puede comprobar desde fuera, como en un PR
publico.

Lo que desaparece sin sesion, no se deshabilita: proponer un concepto, editar,
conectar, deprecar, reclasificar y retirar una arista, y los botones de revisar,
fusionar y revalidar. Quien llegue por URL a `/conceptos/tcp/editar` recibe una nota
explicando que hace falta cuenta; la ruta no se redirige, para que entrar y
volver siga funcionando.

### Que puede cada rol

| Usuario | Puede |
| --- | --- |
| sin cuenta | Leer el estado vigente del grafo |
| con cuenta | Consultar propuestas, revisiones, validaciones e historia |
| `ana`, `bruno` (contribuyen) | Ademas abrir propuestas |
| `carla` (revisa) | Ademas revisar y fusionar |
| `0x-unkwn0wn` (admin) | Todo, salvo revisar lo suyo. Crea cuentas |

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

Cuentas de prueba. Las cuatro entran con la misma contrasena,
**`phoenix-local-dev`** (o la de `SEED_PASSWORD`), que es lo que se quiere de
unas cuentas de prueba y exactamente lo que no se quiere fuera de local — por eso
el seed exige `SEED_PASSWORD` cuando `NODE_ENV=production`:

| Usuario | Rol |
| --- | --- |
| `ana` | contributor |
| `bruno` | contributor |
| `carla` | reviewer |
| `0x-unkwn0wn` | admin |
