# Phoenix-Knowledge

Plataforma colaborativa para modelar, verificar y explorar el conocimiento
tecnico (informatica) como un grafo de conceptos interconectados.

## Principios de diseno (no negociables)

1. Cada concepto existe una unica vez (TCP, Docker, DNS...).
2. Los conceptos se conectan mediante relaciones semanticas tipadas
   (requiere, utiliza, implementa, compara...).
3. Conceptos y relaciones estan respaldados por fuentes y pasan por revision
   antes de publicarse. Nada se escribe directo sobre el grafo publicado.
4. El grafo es coherente y versionado: nunca se edita in-place, cada cambio
   genera una nueva version trazable.
5. Las rutas de aprendizaje son recorridos construidos sobre el grafo, no
   contenido independiente.
6. Los usuarios colaboran mejorando el mismo modelo, no creando copias
   paralelas (como un PR de GitHub, no como un fork de wiki).
7. Un motor de validacion detecta automaticamente duplicados, ciclos ilegales
   y dependencias inconsistentes antes de fusionar cualquier cambio.
8. El contenido se explora como articulo, mapa visual o ruta, sobre la misma
   fuente de datos.
9. **El motor de conocimiento (identidad, version, revision, validacion) esta
   completamente separado del contenido de dominio.** El motor no debe saber
   que es "Docker"; debe poder reutilizarse con otro dominio sin tocar su
   codigo.
10. Objetivo: una representacion estructurada, verificable y mantenible del
    conocimiento tecnico, optimizada tanto para aprender como para explorar.

## Alcance del MVP

### Entra

- Motor de identidad + version + head para **concepto** y **relacion** (no
  para rutas todavia).
- Flujo completo propuesta -> validacion automatica -> revision humana -> merge.
- Motor de validacion con las reglas **core** (no de dominio): duplicados,
  auto-relacion, ciclos en tipos no ciclicos, cardinalidad one-to-one,
  huerfanos, coherencia de dominio.
- `graph_event` como log de cada merge. Sin `graph_snapshot`: el estado se
  reconstruye siempre via `*_head`.
- Un unico dominio sembrado: **Informatica** (`cs`), con conceptos y relaciones
  reales.
- `concept_kind` con clasificaciones basicas, solo para organizar y filtrar
  (no se usan en reglas de validacion todavia).
- API REST documentada (OpenAPI/Swagger basico).
- Frontend con **dos** vistas: **articulo** y **mapa visual** interactivo.
- Autenticacion simulada: sin login. Selector de "actuar como" en la UI que
  manda `X-User-Id`; el backend confia en esa cabecera.

### NO entra (preparado en el esquema, sin implementar)

- Rutas de aprendizaje (`learning_path*`): tablas creadas, sin endpoints ni UI.
- `graph_snapshot` y `snapshot_*_state`: tablas creadas, sin job que las llene.
- Reglas de validacion especificas de dominio.
- Login real, contrasenas, JWT, OAuth.
- Multi-dominio activo simultaneamente.

**Si algo no esta en "Entra", no se implementa sin preguntar antes.**

## Stack (decidido, no reabrir)

| Capa | Eleccion | Por que |
| --- | --- | --- |
| Backend | Node.js + TypeScript | — |
| HTTP | Express | Simplicidad, ecosistema conocido |
| Datos | `pg` + [Kysely](https://kysely.dev) sobre SQL propio | **No Prisma ni TypeORM**: el esquema depende de triggers, indices unicos parciales y FKs compuestas que esos ORMs no modelan bien |
| Migraciones | SQL plano numerado en `db/migrations/` + runner propio minimo | Versionado y sin magia |
| BD | PostgreSQL 16 (via docker-compose, host `5433`) | — |
| Frontend | React + TypeScript + Vite | — |
| Grafo | **Cytoscape.js** | El problema es el layout: trae algoritmos dirigidos por fuerzas de serie. Con react-flow habria que anadir dagre o elkjs igualmente |

No anadir dependencias pesadas (ORMs completos, Next.js, Redux) sin
justificarlo antes: el MVP debe ser simple de leer y de extender.

## Estructura

```
phoenix-knowledge/
├── backend/
│   ├── src/
│   │   ├── engine/        # capa generica: identidad, version, proposal, review, validation
│   │   ├── domain/        # nada de "informatica" hardcodeado salvo el seed
│   │   ├── validation/    # reglas core como funciones independientes + registro
│   │   ├── api/           # rutas Express, controladores
│   │   └── db/            # cliente pg, queries Kysely, runner de migraciones
│   └── test/
├── db/migrations/0001_init.sql
├── frontend/src/{views,api}/
└── CLAUDE.md
```

## Reglas de validacion core (fase 4)

Cada regla es una funcion independiente que recibe la propuesta ya resuelta
contra el estado vigente (via `*_head`) y devuelve violaciones con
`severity: "error" | "warning"`. Un registro central las ejecuta todas y agrega
el resultado en `proposal.validation_report`. Un `error` bloquea el paso a
revision humana; un `warning` no bloquea pero se muestra al revisor.

1. **Duplicado**: ya existe `(source, target, relation_type)` publicado.
2. **Auto-relacion**: source == target.
3. **Ciclo ilegal**: para `allow_cycles = false`, DFS sobre el subgrafo
   publicado de ese tipo incluyendo la arista propuesta.
4. **Cardinalidad**: con `one-to-one`, ni source ni target pueden tener ya otra
   relacion publicada de ese tipo.
5. **Huerfano**: relacion hacia un concepto inexistente o `deprecated`.
6. **Coherencia de dominio**: ya la fuerza el trigger `check_relation_domain`,
   pero la regla debe reportarla como error legible en la API, no como un 500
   crudo de Postgres.

Nada de reglas de dominio todavia.

## Fases

Ir **fase a fase** y **parar al final de cada una** a esperar confirmacion.

1. ✅ Setup del repo + migracion inicial + seed del dominio `cs`.
2. ✅ API del motor de conceptos: crear propuesta, validar, listar, revisar,
   aprobar/rechazar, merge (genera `concept_version` + `graph_event`).
3. ✅ Lo mismo para relaciones.
4. ✅ Motor de validacion enchufado al flujo de propuestas.
5. ✅ Frontend: selector de usuario simulado, vista articulo, vista mapa.
6. ✅ Pulido: errores consistentes, README de arranque local.

**MVP completo.** Lo que queda fuera sigue siendo lo de "NO entra", mas los dos
huecos conocidos: `one-to-many` sin comprobar y la deprecacion en cascada.

## Convenciones de trabajo

- **Tests** para las reglas de validacion: al menos uno por regla, con caso
  positivo y negativo. Es la parte con mas logica y mas riesgo de bugs sutiles.
- `npm run check` (lint + typecheck + tests) antes de commitear. Los tests del
  backend necesitan `npm run db:up`; los del frontend, no.
- **Commits pequenos y descriptivos**, uno por unidad de trabajo coherente. No
  un commit gigante por fase.
- Ante una ambiguedad real en el esquema o las instrucciones, **preguntar antes
  de asumir** — especialmente si implica cambiar el DDL.
- El DDL de `0001_init.sql` esta revisado y decidido. Si algo se mejoraria, se
  comenta primero; no se rediseña por iniciativa propia.

## Notas de implementacion

- **El seed no escribe directo sobre el grafo publicado.** Crea la propuesta
  (ya `merged`), la version, el head y el `graph_event`, igual que hara la API.
  El estado sembrado es indistinguible del que produce el flujo normal.
- **`graph_event.event_seq` no tiene secuencia propia** porque debe ser densa y
  ordenada *por dominio*. `engine/graphEvent.ts` la calcula bloqueando la fila
  del dominio (`SELECT ... FOR UPDATE`), que serializa los merges de un mismo
  dominio y deja libres los de dominios distintos.
- **La evidencia respalda UNA version concreta** (`CHECK` en `evidence`). Al
  crear una version nueva, el merge tendra que revincular la evidencia vigente:
  no se hereda sola.
- `relation` no tiene `domain_id`: el dominio de una relacion se deriva de sus
  conceptos, y el trigger `check_relation_domain` garantiza que ambos coinciden.
- Al crear la identidad de una relacion hay que usar `.defaultValues()`, no
  `.values({})`: lo segundo compila a `insert into relation () values ()`, que
  Postgres rechaza. Aplica a cualquier tabla sin columnas propias (fase 3).
- Los tipos de relacion sembrados (`requires`, `uses`, `implements`...) son
  **genericos del motor** (`domain_id NULL`), porque no son nociones de
  informatica. Un dominio solo deberia declarar tipos propios si de verdad los
  necesita.
- `required_by` y `preceded_by` existen solo como inversas para recorrer el
  grafo en la direccion contraria. No se siembran instancias: materializar las
  dos direcciones duplicaria la misma arista.
- El tipado de Kysely (`db/schema.ts`) esta escrito a mano en paralelo con el
  DDL. Si se toca el SQL, hay que tocar ese fichero.

### RESUELTO: semantica de estados y `superseded` (migracion 0002)

`uniq_published_relation` reservaba el trio de por vida porque `published`
significaba dos cosas: "es la version vigente" y "lo fue alguna vez". Decision
tomada: separar las dos con un estado nuevo.

| Estado | Significado |
| --- | --- |
| `draft` | Borrador, nunca publicado |
| `in_review` | En revision |
| `published` | Version **vigente**, la que apunta `*_head` |
| `superseded` | Fue publicada y una version posterior la sustituyo |
| `deprecated` | La entidad ya no esta vigente conceptualmente |
| `rejected` | Version que nunca se acepto |

**La misma semantica para conceptos, relaciones y rutas**, para que `published`
no signifique cosas distintas segun la entidad.

**La inmutabilidad es de CONTENIDO.** El nombre, el cuerpo y los extremos de una
version no cambian nunca; su estado editorial si evoluciona. `graph_event`
conserva la auditoria.

Orden obligatorio del merge (`engine/versionTransition.ts`):

1. Bloquear el `head`.
2. `published` -> `superseded` en la version vigente.
3. Insertar la nueva como `published` (o `deprecated`).
4. Mover el `head`.
5. Anotar el `graph_event`.

El paso 2 antes del 3 no es opcional: los indices `uniq_published_*_version`
admiten una sola version publicada por entidad, asi que invertir el orden lo para
la base de datos. Un trigger impide ademas que el `head` apunte a una version
`superseded` o a un borrador.

Con esto, `uniq_published_relation` significa por fin "una sola arista vigente
por trio", y quedan desbloqueados: anadir fuentes a una relacion, reclasificar
A -> B -> A, y recrear una arista deprecada.

### Deprecar un concepto con aristas vivas

**Sin cascada automatica en el MVP.** Deprecar en cascada decidiria por el autor
que aristas sobran, y esa es la clase de decision que el flujo de revision existe
para no tomar sola. La regla `concept_deprecate_has_no_relations` bloquea y
devuelve la lista de aristas a deprecar primero, tambien estructurada en
`context.relations` para que la UI pueda ofrecer la accion.

Mas adelante cabria una propuesta atomica que depreque el concepto y sus aristas
de una vez; necesitaria un payload compuesto y queda fuera del MVP.

### Decisiones de la fase 2 (reutilizar en la fase 3)

- **`open` no significa "revisable".** Que una propuesta pueda avanzar se deriva
  de `validation_report.errorCount === 0`, no de un estado aparte. Dos fuentes
  para lo mismo acabarian contradiciendose. `validating` es transitorio y existe
  para que una validacion que reviente deje rastro.
- **Aprobar exige informe limpio; rechazar no.** No tiene sentido obligar al
  autor a arreglar algo que se va a descartar.
- **Nadie revisa su propia propuesta, ni siendo admin** (principio 6). El valor
  de la revision es que la mire otra persona.
- **El merge revalida dentro de su transaccion.** El informe guardado al aprobar
  solo informaba al revisor: entre aprobar y fusionar, otra propuesta pudo tomar
  el slug o deprecar el objetivo. Si la revalidacion falla, responde 422 y el
  informe se persiste *fuera* de la transaccion abortada, que si no lo borraria.
- **El dominio se bloquea al principio del merge**, no al final (`locks.ts`).
  Serializa los merges de un dominio; a cambio da `event_seq` denso, `version_num`
  sin colisiones y revalidacion sobre un grafo que nadie mueve.
- **La version se atribuye al autor de la propuesta, no a quien fusiona.**
- **`slug` nunca se edita** (400 si aparece en un payload de edicion): es la URL
  publica y es identidad.
- **Una version es una instantanea completa, no un diff.** Los campos ausentes en
  una edicion se arrastran de la version vigente.
- **La evidencia se arrastra al crear una version nueva.** Sin eso, cada edicion
  perderia las fuentes, porque la tabla ata cada fila a UNA version. Anadir
  fuentes se hace por el payload; quitarlas no esta soportado todavia.
- **Las fuentes nuevas se materializan al fusionar, no al proponer**, para que una
  propuesta rechazada no deje filas sueltas.
- **Los tests usan una base aparte** (`phoenix_knowledge_test`) y un dominio
  `test` propio, no el `cs` sembrado: el motor no debe depender del dominio.
  `npm test` necesita `npm run db:up`.

### Decisiones de la interfaz de propuestas

- **Los permisos los resuelve el servidor.** `canReview`, `canMerge` y
  `canEditPayload` vienen calculados y la interfaz obedece. Replicar las reglas
  en el cliente seria la forma segura de que acabaran discrepando.
- **Excepcion deliberada**: `canReview` mezcla "tu rol lo permite" con "el
  informe deja avanzar", y el motivo cambia por completo que tiene que hacer el
  usuario. La vista los separa para poder decir cual de los dos le bloquea.
- **Cuando una accion no se puede, se dice por que**, en vez de esconder el
  boton. Que nadie apruebe lo suyo, o que un error bloquee aprobar pero no
  rechazar, son reglas del modelo y merecen explicarse.
- **En una edicion el formulario viene relleno con la version vigente** y se
  envian solo los campos que difieren: mandar campos sin cambios haria que la
  regla `concept_edit_is_a_change` rechazara la propuesta.
- El editor de fuentes solo declara fuentes NUEVAS, que es el caso comun. El
  backend deduplica por titulo y tipo al fusionar, asi que citar dos veces la
  misma RFC no crea dos filas.

### Decisiones de la fase 6

- **Un solo sobre de error y un solo sitio que lo escribe.** `errorHandler` es el
  unico que serializa; `notFoundHandler` delega en el en vez de construir el JSON
  a mano, porque coincidir por disciplina es como acaban divergiendo. Se traducen
  tambien los errores de `http-errors` que lanza `express.json()` (JSON invalido,
  cuerpo demasiado grande): sin eso salian como 500, culpando al servidor de algo
  que mando mal el cliente.
- **No existir no es un conflicto.** "No existe la propuesta" daba 404 al leer y
  409 al revisar o fusionar. La misma condicion tiene que dar el mismo codigo.
- **Solo el 422 lleva carga util** (`details.report`). Si otros errores
  devolvieran datos, la forma de la respuesta dependeria de por que fallo.
- **El OpenAPI declara el 500 por construccion** (helper `responses`), no a mano
  en veintiuna operaciones. El resto de codigos se declaran contra lo que cada
  ruta lanza de verdad: `POST /proposals` no declara 422 porque una propuesta con
  errores se crea igual y responde 201 con el informe dentro.
- **En el frontend, un fallo de red es un `ApiError`** con `status = 0`. Antes
  `fetch` rechazaba con un `TypeError` crudo y cada vista lo contaba a su manera;
  el unico que sabe que ha pasado es el cliente. De ahi salen `describeError` (un
  texto de respaldo, no seis) y `<ErrorNotice>` (una forma).
- **`asApiError` envuelve en vez de reducir a texto**: las vistas necesitan el
  objeto entero porque el 422 trae el informe. Y nada se relanza dentro de un
  `async`: no lo recoge ningun boundary y se pierde como promesa rechazada.
- **ESLint sin reglas de estilo y sin el conjunto con tipos.** El formato no se
  discute con un linter, y `recommendedTypeChecked` inundaria de avisos sobre
  `any` cada sitio donde se lee un `jsonb`. Lo que si entra son `react-hooks`.
- **El mapa se carga con `lazy`**: Cytoscape era la mitad del peso y lo pagaba
  quien solo iba a leer un articulo (680 kB -> 231 kB de carga inicial).

### Decisiones de la fase 5

- **El trazo de una arista codifica la politica de su tipo**, no decora: continua
  si es aciclica, a trazos si admite ciclos, sin punta si es simetrica, gruesa si
  es one-to-one. Es informacion que el backend ya publica en `/relation-types`.
- **El color de un tipo se reparte por orden alfabetico dentro del dominio**, no
  se asigna por codigo. Asi el frontend tampoco sabe que existe "requires", y un
  dominio nuevo recibe una paleta coherente sin tocar `relationStyle.ts`.
- **La monoespaciada es la voz principal, no la de apoyo.** En este modelo el
  `slug` es la identidad real de un concepto, y los codigos de tipo, los estados
  y los numeros de version son identificadores de maquina: componerlos en
  monoespaciada dice la verdad sobre que son. La prosa usa la sans, porque eso si
  lo escribe una persona.
- **En el articulo, las conexiones van antes que el cuerpo.** Un concepto aqui no
  es una pagina suelta: es un nodo, y de que depende dice tanto como el texto.
  Las fuentes tienen seccion propia y no son notas al pie (principio 3), y la
  historia se muestra siempre, porque ocultarla fingiria que el contenido es
  definitivo.
- **Router propio sobre el hash**, ~40 lineas, en vez de react-router: son tres
  rutas. Sobre el hash y no sobre history para que recargar en `/cs/tcp` funcione
  sin configurar el servidor.
- **Vite hace de proxy a `/api`**, asi que el frontend no depende de la cabecera
  CORS del backend, que solo esta abierta porque el MVP vive en local.
- El layout `cose` es **asincrono aunque no anime**: reencuadrar antes de
  `layoutstop` ajusta a posiciones que no son las finales y deja el grafo fuera
  de vista. Y hay que darle el `boundingBox` del contenedor o reparte los nodos
  en una caja cuadrada y sobra medio lienzo.
- **Trampa de CSS Grid**: acotar la pista con `minmax(0, 1fr)` no basta; un grid
  item tiene `min-width: auto` y no baja de su `min-content`. Hacen falta las dos
  cosas.

### Decisiones de la fase 4

- **Las reglas de grafo razonan sobre la ARISTA EFECTIVA**, no sobre el payload:
  el de una edicion no lleva los extremos porque no son editables, y salen de la
  version vigente. Lo resuelve `resolveProposedEdge` en `rules/relationCore.ts`.
- **La deteccion de ciclos es alcanzabilidad, no un DFS en memoria.** Un CTE
  recursivo busca un camino destino -> origen entre las aristas vigentes del
  mismo tipo; el `path` que devuelve ES el ciclo, y se le ensena al revisor. El
  array de camino evita revisitar nodos, asi que termina aunque el subgrafo ya
  tuviera ciclos sembrados a mano.
- **Al reclasificar, la propia arista se excluye del subgrafo** antes de
  comprobar ciclos, duplicados y cardinalidad: la version que hoy ocupa el grafo
  va a ser sustituida por la propuesta.
- **En un tipo simetrico, la inversa es un duplicado.** "A compares_with B" y
  "B compares_with A" son la misma afirmacion; el indice unico no puede verlo
  porque compara la tupla literal. Es un error, no un aviso: materializar las dos
  dibujaria dos aristas para un solo hecho.
- **`relation_not_self` lee el payload en crudo**, sin pasar por el parser. Si se
  apoyara en el, el parser lanzaria su 400 y la violacion apareceria como "la
  regla no pudo comprobarse". Su defensa principal sigue siendo el 400 y el CHECK.
- **`one-to-many` no se comprueba**: la seccion 5 solo pide one-to-one, y decidir
  de que lado cae el limite es modelado que conviene acordar antes. Hoy se
  comporta como `many-to-many`. Hueco conocido.
- El 409 de `assertTripleAvailable` en el merge queda **inalcanzable por el camino
  normal** desde que existe `relation_not_duplicated`: la revalidacion del merge
  corta antes con un 422 que lleva el informe. Se conserva como ultima linea.

### Decisiones de la fase 3

- **El esqueleto del merge es comun** (`engine/merge.ts`): bloqueo, revalidacion,
  evento y cierre de la propuesta valen igual para conceptos y relaciones.
  Duplicarlo seria la forma mas facil de que las garantias se desincronizaran.
  Lo especifico de cada entidad vive en `conceptMerge.ts` y `relationMerge.ts`.
- **Los extremos de una relacion no se editan; el tipo si.** Cambiar origen o
  destino no corrige la afirmacion, hace otra: eso se expresa deprecando y
  creando. Reclasificar el tipo es corregir la misma afirmacion.
- **La auto-relacion se corta al parsear** (400), no como regla de validacion: es
  un error de forma que no depende del estado del grafo y no hay nada que un
  revisor pueda valorar.
- **Una relacion se identifica por su id o por su trio** (`sourceSlug`,
  `relationType`, `targetSlug`). No tiene slug, y copiar un UUID es incomodo.
- **La evidencia esta compartida** en `engine/evidence.ts`, parametrizada por
  concepto o relacion, porque la tabla `evidence` ata cada fila a exactamente
  una version de una de las dos.
- **El motor traduce los errores de integridad**, no solo el manejador de
  Express: `mergeProposal` debe cumplir su contrato ("lanza AppError") tambien
  cuando lo llama un test o un script. Un error crudo del driver escapandose
  seria una fuga de la capa de datos.
- **`GET /domains/:code/graph`** devuelve nodos y aristas de golpe, con el grado
  de cada nodo, porque la vista mapa de la fase 5 no debe hacer N peticiones.
- **`supersedeVersion` filtra por `status = 'published'`** para ser idempotente y
  para no poder "resucitar" una version deprecada convirtiendola en superada.
