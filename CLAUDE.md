# Xpansive

Plataforma colaborativa para modelar, verificar y explorar el conocimiento
tecnico (informatica) como un grafo de conceptos interconectados.

## Principios de diseno (no negociables)

1. Cada concepto existe una unica vez dentro de su espacio (TCP, Docker,
   DNS...). Desde la migracion 0024 pertenece a `knowledge_space`, no a un área;
   todas las áreas del espacio lo comparten.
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
  huerfanos, coherencia de dominio. **La sexta se retiro en la fase 10**: sin
  dominios en el conocimiento no hay coherencia que comprobar.
- `graph_event` como log de cada merge. Sin `graph_snapshot`: el estado se
  reconstruye siempre via `*_head`.
- Un unico dominio sembrado: **Informatica** (`cs`), con conceptos y relaciones
  reales.
- `concept_kind` con clasificaciones basicas, solo para organizar y filtrar
  (no se usan en reglas de validacion todavia).
- API REST documentada (OpenAPI/Swagger basico).
- Frontend con **dos** vistas: **articulo** y **mapa visual** interactivo (la
  tercera, **ruta**, llego en la fase 8).
- ~~Autenticacion simulada: sin login. Selector de "actuar como" en la UI que
  manda `X-User-Id`.~~ **Sustituido en la fase 7 por cuentas reales**: login con
  contrasena, cookie de sesion httpOnly y vista publica de solo lectura.

### NO entra (preparado en el esquema, sin implementar)

- ~~Rutas de aprendizaje (`learning_path*`): tablas creadas, sin endpoints ni
  UI.~~ **Hechas en la fase 8**, pero como MVP editorial: se crean y editan
  directas, sin propuesta, validacion, revision ni versionado. Siguen fuera el
  progreso por usuario y los ejercicios corregidos. **Las propuestas y el
  versionado llegaron en la fase 11**: una version incluye metadatos y bloques.
- `graph_snapshot` y `snapshot_*_state`: tablas creadas, sin job que las llene.
- Reglas de validacion especificas de dominio.
- ~~Login real, contrasenas.~~ Hechos en la fase 7. Siguen fuera: JWT, OAuth,
  registro publico, recuperar contrasena y verificacion de email.
- ~~Multi-dominio activo simultaneamente.~~ **Resuelto en la fase 10** por la via
  contraria a la que se venia intentando: en vez de conectar dominios entre si
  (fase 9) o jerarquizarlos, se les quito el conocimiento. Los conceptos son
  **globales** y los dominios agrupan **rutas**. "TLS es de redes y de seguridad"
  se afirma ahora sin modelo nuevo: lo estudian rutas de las dos areas.
  Sigue fuera la jerarquia de dominios (`parent_domain_id`), que ya no hace
  falta para el problema que la motivaba.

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
xpansive/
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
6. ~~**Coherencia de dominio**~~: **RETIRADA en la fase 10** (migracion 0014).
   Afirmaba que los extremos y el tipo de una arista vivian en el mismo dominio;
   la 0012 la reescribio para admitir el cruce a cambio de vocabulario generico,
   y la 0014 la dejo sin objeto — toda arista une dos conceptos del mismo
   catalogo. No se relaja: se queda sin nada que comprobar. Quedan cinco.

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
7. ✅ Cuentas reales y vista publica de solo lectura (fuera del MVP original;
   pedido explicitamente).
8. ✅ Rutas de aprendizaje: lecciones que explican los fundamentos de un tema
   apoyandose en los conceptos del grafo (fuera del MVP original; pedido
   explicitamente).
9. ✅ Relaciones entre dominios: una arista puede unir conceptos de dos dominios
   si usa un tipo generico del motor (fuera del MVP original; pedido
   explicitamente). **Retirada en la fase 10**, que se llevo por delante la
   frontera que esta fase habia aprendido a cruzar.
10. ✅ **Conceptos globales** (migracion 0014): un concepto deja de pertenecer a
    un dominio. El catalogo, el vocabulario y el grafo son unicos; los dominios
    agrupan rutas, y una ruta usa conceptos que no le pertenecen (fuera del MVP
    original; pedido explicitamente).
11. ✅ **Rutas versionadas y revisadas** (migracion 0015): `create_path` y
    `edit_path` recorren validacion, revision y merge; el editor ya no escribe
    una ruta publicada directamente.
12. ✅ **Diff y obsolescencia** (migracion 0016): cada cambio sobre una entidad
    existente captura su version base. La lectura calcula antes/despues para
    conceptos, relaciones y rutas; revisar y fusionar quedan bloqueados si el
    head avanzo, con rebase explicito del autor.
13. ✅ **Analisis derivado del grafo** (migracion 0028): prerrequisitos,
    dependencias, dependientes, caminos, distancia al fundamento, afinidad y
    centralidad, todo CALCULADO sobre el grafo publicado y nada persistido. Lo
    unico que se guarda es lo que no se puede derivar: la semantica de cada tipo
    de relacion (fuera del MVP original; pedido explicitamente).

**MVP completo.** Lo que queda fuera sigue siendo lo de "NO entra", mas los dos
huecos conocidos: `one-to-many` sin comprobar y la deprecacion en cascada. El
tercero —los slugs homonimos entre dominios— lo cerro la fase 10.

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
- **El seed puebla una base vacia, una vez, y NUNCA destruye.** Si el dominio
  `cs` ya existe, no toca nada y sale con 0: su sitio es el arranque de un
  despliegue, y ahi la segunda pasada no puede tumbar el proceso. Existio un
  `--reset` que hacia `TRUNCATE` del modelo entero para sembrar encima; se
  retiro, porque con mas de un dominio y contenido escrito por personas ese
  comando era una perdida de datos esperando a que alguien lo tecleara por
  costumbre — y lo que borraba no era "el seed", era todo. Para empezar de cero
  en local queda `npm run db:reset`, que tira el volumen de Docker: eso al menos
  se lee como lo que es. Lo fija `seedOnce.test.ts`.
- **Dominios y clasificaciones se crean por administracion, no por propuesta.**
  `POST /domains` y `POST /concept-kinds`, ambos solo admin. No es una excepcion
  al principio 3: ninguno de los dos afirma nada sobre el mundo — uno es el
  continente de las rutas y el otro una etiqueta. Leerlos sigue siendo publico,
  como el resto del catalogo.
- **Una clasificacion nueva amplia el vocabulario de TODO el catalogo.** Hasta la
  0014 quedaba atada a su dominio, y la cautela tenia sentido: decidir que
  "vulnerabilidad" es una nocion universal del motor era el tipo de afirmacion
  que el principio 9 pide no colar por la puerta de atras. Esa cautela se quedo
  sin sujeto — si los conceptos no estan en ningun dominio, una clasificacion que
  solo valiera en uno no podria aplicarse a ninguno. Lo que la sustituye es
  editorial: quien declare una debe saber que la vera todo el mundo.
- **Todas las clasificaciones son del motor desde la 0014.** La 0013 habia movido
  `protocol`, `algorithm` y `tool` a genericas dejando `operating_system` y
  `language` en `cs`, y ese reparto era una factura reconocida de tener dominios
  planos. La 0014 lo disuelve: si un concepto no pertenece a un dominio, una
  clasificacion "propia de cs" no tendria a que aplicarse. `concept_kind.domain_id`
  y el trigger `check_concept_kind_domain` desaparecen.
- **Un dominio nuevo nace completo.** Antes nacia a medias —sin clasificaciones
  propias no podia publicar nada— y el alta de clasificaciones era la otra mitad
  obligatoria de crearlo. Desde la 0014 sus rutas pueden apoyarse el primer dia en
  cualquier concepto ya publicado y en todo el vocabulario, porque nada de eso es
  de nadie.
- **Un dominio no se renombra**, porque su `code` es la primera mitad de la URL
  publica de sus rutas. Borrarlo si es menos grave que antes: se lleva sus rutas
  y no toca ni un concepto, que es lo que comprueba `globalConcepts.test.ts`.
- **La pantalla de dominios sigue llevando las dos mitades juntas**
  (`#/admin/dominios`), pero ya no por necesidad: un dominio nuevo funciona sin
  declarar nada. Siguen juntas porque son la misma clase de trabajo — declarar la
  estructura sobre la que otros escriben.
- **`admin` es un area con secciones**, no una vista. `#/admin` a secas cae en
  usuarios; una seccion desconocida cae ahi tambien en vez de romper. Hay test.
- **El selector de dominio solo aparece dentro de las rutas.** Tenerlo siempre en
  la cabecera afirmaba que estabas "dentro de un dominio" mientras leias una ficha
  de TCP, y esa es exactamente la idea que la 0014 retira. Con un solo dominio es
  un rotulo y no un desplegable, por la regla de siempre: no ofrecer una eleccion
  que no existe.
- **`requireCode` y `requireSlug` son distintos a proposito.** Un slug de
  concepto lleva guiones porque es una URL (`control-de-flujo`); un codigo de
  catalogo lleva guion bajo porque es un identificador (`abstract_concept`,
  `depends_on`). Validar los segundos con la regla de los primeros rechazaria lo
  que el propio seed siembra.
- **`graph_event.event_seq` no tiene secuencia propia** porque debe ser densa: un
  `SEQUENCE` deja huecos en cuanto una transaccion aborta. Es una sola secuencia
  global desde la 0014 —antes era densa *por dominio*— y lo que la protege de dos
  merges concurrentes es el lock global de `engine/locks.ts`.
- **La evidencia respalda UNA version concreta** (`CHECK` en `evidence`). Al
  crear una version nueva, el merge tendra que revincular la evidencia vigente:
  no se hereda sola.
- `relation` nunca tuvo `domain_id`, y desde la 0014 tampoco lo tienen sus
  extremos: una arista une dos conceptos del mismo catalogo. El trigger
  `check_relation_domain` desaparecio con la migracion, igual que
  `sourceDomainId` / `targetDomainId` en `getCurrentRelationVersion`.
- Al crear la identidad de una relacion hay que usar `.defaultValues()`, no
  `.values({})`: lo segundo compila a `insert into relation () values ()`, que
  Postgres rechaza. Aplica a cualquier tabla sin columnas propias (fase 3).
- Los tipos de relacion (`requires`, `uses`, `implements`...) son **del motor**,
  sin excepcion desde la 0014: `relation_type.domain_id` no existe. Un tipo propio
  de un dominio no tendria aristas a las que aplicarse.
- **Un tipo de relacion nuevo nace sin semantica, y eso es deliberado** (0028): con
  los valores por defecto no participa en dependencias ni en aprendizaje, asi que
  declararlo no cambia en silencio los prerrequisitos de nada. Quien lo declare tiene
  que decir a que grupo pertenece y hacia donde apunta su profundidad. El seed lo hace
  en `csDomain.ts`; una base ya sembrada, en la propia migracion.
- `required_by` y `preceded_by` existen solo como inversas para recorrer el
  grafo en la direccion contraria. No se siembran instancias: materializar las
  dos direcciones duplicaria la misma arista.
- El tipado de Kysely (`db/schema.ts`) esta escrito a mano en paralelo con el
  DDL. Si se toca el SQL, hay que tocar ese fichero.

### Decisiones de la fase 8: rutas, bloques y lecciones

**Una ruta ENSENA los fundamentos apoyandose en el grafo.** La division del
trabajo es esta, y es lo unico que no se negocia:

| Capa | Responsabilidad |
| --- | --- |
| Ruta | El recorrido: que se estudia y en que orden |
| Bloque | Una leccion: **como encajan** varios conceptos |
| Concepto | **La pieza**: que es, con sus fuentes y su historia |
| Grafo | Explorar relaciones fuera de la ruta |

- **Un bloque es una leccion**: `objective` (una linea), `body` (la explicacion,
  hasta 6.000), los conceptos que usa (`primary`/`support`) y hasta cinco
  `questions` de cierre, sin respuesta guardada — la respuesta esta en la ficha.
- **`[[slug]]` en el cuerpo, y solo de conceptos del propio bloque.** Es la
  regla que sostiene la division: una leccion no se apoya en algo que no ha
  puesto sobre la mesa. Lo comprueba el motor (400 legible) y lo comprueba
  tambien el dataset del seed en `csDomain.test.ts`, sin tocar la base.
- **Un principal que no se menciona en la leccion es decorado**: o se usa, o pasa
  a apoyo, o sobra. Hay test.
- **La leccion no reescribe la ficha.** El tope de 6.000 no es tecnico: da para
  tres o cinco parrafos sobre como encajan las piezas, y no para el articulo de
  ninguna.
- **HISTORIAL DE INTENTOS. Leer antes de rediseniar esto otra vez.**
  1. Paso con objetivo, contexto, criterios y comprobaciones ancladas (0006):
     retirado en la 0007 por leerse como una leccion... cuando el encargo de
     entonces era que la ruta NO ensenara.
  2. Todo desplegado en una pagina larga: se leia como documentacion.
  3. Paso con pagina propia y navegacion anterior/siguiente: retirado en la 0008
     por meter un nivel de contenido entre la ruta y la ficha.
  4. Bloques con solo una transicion de dos lineas (0008): **demasiado poco** —
     la ruta ya no ensenaba nada.
  La 0009 vuelve a la leccion completa, ahora por decision explicita: **la ruta
  debe explicar los fundamentos usando los conceptos**. Lo que sobrevive de los
  cuatro intentos no es una forma, es la frontera: la leccion explica el
  conjunto, la ficha explica la pieza, y nada de lo que hay en una ruta se
  publica sin estar respaldado por conceptos que si pasan por revision.
- **"Bloque" y no "paso".** Un paso sugiere un lugar por el que se pasa y acabo
  pidiendo pagina y navegacion; un bloque agrupa y se lee donde esta. El nombre
  estaba tirando del diseno.
- **Las migraciones de rutas renombran, no recrean** (0008 y 0009): las filas
  sembradas y sus conceptos sobreviven a cada cambio de modelo, y se renombran
  tambien indices y constraints — un `learning_path_step_pkey` en una tabla
  `learning_path_block` es justo la clase de resto que despista a los seis meses.
- **El hilo de navegacion viaja en la query del hash**
  (`#/conceptos/tcp?dominio=sec&ruta=analisis&bloque=2`), no en un segmento. La
  URL canonica de un concepto sigue siendo `#/conceptos/tcp`: el hilo dice de
  donde vienes,
  no que estas mirando, y borrarlo de la barra lleva al mismo sitio. Con el, la
  ficha pinta una miga de pan (`ruta › bloque › concepto`) y la vuelta cae en el
  bloque exacto, no arriba del todo.
- **Esa miga se pide aparte y falla en silencio.** Si la ruta desaparecio o la
  peticion falla, el articulo se lee igual: es un extra, no parte de la ficha.
- **`uniq_block_concept` se conserva de la 0006.** No era pedagogia: impide que
  el mismo concepto aparezca dos veces en un bloque, que no afirma nada.
- **Una ruta no pasa por el motor.** Se crea y edita con `POST`/`PATCH` de admin,
  sin propuesta, validacion, revision ni versionado: es lo unico del sistema que
  se escribe directo sobre lo publicado. Es deliberado para el MVP editorial, y
  es el hueco conocido mas gordo que queda.

### Decisiones de la fase 10: conceptos globales (migracion 0014)

**Un concepto no pertenece a ningun dominio.** La regla que ocupa el sitio de
todas las anteriores es esta:

```text
Los dominios contienen rutas.
Las rutas usan conceptos.
Los conceptos no pertenecen a ningun dominio.
```

**Por que se retiro la fase 9 entera.** La 0012 habia permitido que una arista
cruzara de un dominio a otro a cambio de exigir vocabulario del motor, y eso
resolvia el sintoma: se podia *hablar* de TCP desde ciberseguridad. No resolvia
la causa, que era que TCP fuera de informatica. Mientras la unicidad fuera
`(domain_id, slug)`, `cs/tcp` y `sec/tcp` podian coexistir y el principio 1
dependia de la disciplina editorial. La salida documentada entonces era
`domain.parent_domain_id` mas un indice sobre la raiz del arbol; la que se tomo
es la contraria y mas simple — quitarle el dominio al concepto. Con ella
desaparecen a la vez los tres problemas que la jerarquia venia a resolver: los
slugs homonimos, la pertenencia multiple y el reparto de clasificaciones.

**Lo que se llevo por delante, y no era opcional:**

- `concept_kind.domain_id` y el trigger `check_concept_kind_domain`. Una
  clasificacion propia de un dominio no tiene a que aplicarse.
- `relation_type.domain_id` y el trigger `check_relation_domain`. Con ellos, la
  regla `relation_domain_coherent` — que no se relaja, se queda sin objeto: no
  hay frontera que cruzar. Las reglas core pasan de seis a cinco.
- `graph_event.domain_id`. El log era por dominio y `event_seq` denso dentro de
  cada uno; ahora es una secuencia global. Con ello desaparece el reparto de la
  0012, que escribia una fila por dominio afectado.

**El lock del merge pasa a ser uno solo.** Antes se bloqueaba la fila del dominio
(`lockDomains`), lo que serializaba los merges de un dominio y dejaba libres los
de otros. Sin dominios no hay particion natural del grafo, asi que `lockGraph`
toma un `pg_advisory_xact_lock` unico. Es un advisory lock y no una fila centinela
porque no hay ninguna tabla cuya fila signifique "el grafo": inventarse una solo
para bloquearla seria modelar un candado como si fuera un dato. **El precio se
acepta a sabiendas**: los merges dejan de ir en paralelo del todo. A esta escala
no es un cuello de botella, y si algun dia lo es, la salida es particionar por
componente conexa — no volver a atar el concepto a un dominio.

- **Lo que puede diferir entre dos rutas que comparten concepto vive en la fila
  de uso**, no en el concepto: `role`, `position`, `context` y `required` en
  `learning_path_block_concept`. Sin eso, globalizar el concepto no serviria de
  nada — "TCP en fundamentos de redes" y "TCP en analisis de trafico" necesitan
  decir cosas distintas, y esa es justo la necesidad que antes obligaba a tener
  dos TCP. `context` esta acotado a 600 caracteres a proposito: es un encuadre,
  no una segunda explicacion del concepto.
- **`role` se conserva como `primary`/`support`.** El encargo proponia
  `CORE`/`PREREQUISITE`; renombrarlo solo habria cambiado el idioma de los datos.
- **La pertenencia anterior no se tira: se guarda en `concept_domain_legacy`.** El
  `ALTER` borraba el unico sitio donde constaba que "tcp" nacio en "cs", y esa es
  la informacion que haria falta para dar marcha atras o para construir algun dia
  una pertenencia multiple de verdad. No la lee nadie en caliente.
- **La migracion aborta antes de tocar nada si hay slugs homonimos.** Decidir cual
  de dos conceptos que reclaman la misma identidad sobrevive es una decision
  editorial, y una migracion no debe tomarla sola. Aborta con la lista. Misma
  guarda para los codigos repetidos de `concept_kind` y `relation_type`.
- **El dominio sigue existiendo, y sigue significando algo**: agrupa rutas. Por
  eso `learning_path.domain_id` sobrevivio a la migracion y `concept.domain_id`
  no. "De que area es un concepto" se responde por `usedIn` en su ficha — las
  rutas que lo estudian, que pueden ser varias.
- **`?usedByDomain=` es una lente, no una pertenencia.** Filtra el catalogo por
  "lo que estudian las rutas de este dominio", y el mismo concepto aparece bajo
  todos los que lo usen. Se resuelve con `EXISTS` y no con un `JOIN`: un concepto
  usado por tres rutas del dominio tiene que salir una vez, no tres.
- **En el mapa, la identidad de un nodo vuelve a ser el slug.** La 0012 habia
  tenido que componer `dominio/slug` porque Cytoscape habria fundido dos `tcp` en
  uno; con unicidad global ese riesgo desaparece en origen, y con el los **nodos
  frontera**: no hay borde que dibujar cuando el grafo es uno.
- **Las URLs con dominio siguen funcionando.** `legacyRedirect` traduce `#/cs/tcp`
  a `#/conceptos/tcp` y reescribe la barra, para que la URL vieja no se siga
  copiando. **No conserva el dominio al traducir**, y eso es deliberado: mandar
  `#/cs/tcp` y `#/sec/tcp` al mismo sitio es exactamente lo que el refactor
  afirma. Lo que NO traduce son las rutas de aprendizaje (`#/cs/rutas/...`), que
  si son del dominio. Hay test de que todo lo que traduce cae en una ruta valida
  y de que no toca lo que ya es nuevo — sin eso, `useRoute` entraria en bucle.
- **LO QUE SE ABRIO SIN PEDIRLO: una ruta ya puede cruzar.** `setBlocks` exigia
  que todos los conceptos de una ruta fueran de su dominio, y esa comprobacion se
  retira porque no hay nada que comprobar. Es el efecto util del refactor y el
  motivo por el que se pidio.
- **Lo que NO se hizo, y es deliberado:** no se crearon facetas (`Domain → Facet →
  Route`), porque el objetivo —reutilizar TCP— lo cumple globalizar el concepto y
  no anadir un nivel; ni categorias ni etiquetas globales, porque `concept_kind`
  ya es exactamente eso desde que es unica. Ninguna de las dos se descarta para
  siempre; las dos se pueden anadir despues sin deshacer nada de esto.
- **No hubo colisiones que resolver.** El encargo pedia detectar duplicados,
  elegir un canonico y redirigir referencias; al aplicarse, `sec` tenia cero
  conceptos y los 25 slugs de `cs` ya eran unicos globalmente. La guarda de la
  migracion queda como red, no como fusionador — construir uno para cero filas
  habria sido codigo sin caso de uso ni forma de probarlo.

### Decisiones de la fase 13: analisis derivado (migracion 0028)

**La regla que ordena la fase entera: lo derivable no se persiste.** Prerrequisitos,
dependencias, dependientes, caminos, distancia al fundamento, afinidad, centralidad
y contadores de rutas salen del grafo publicado en cada peticion. Una columna con
cualquiera de ellos seria una copia de algo calculable, y una copia se desincroniza.

- **Lo unico que se guardo es lo que NO se puede derivar**: que significa cada tipo
  de relacion (`semantic_group`, `semantic_direction`, `traversal_weight`,
  `in_dependencies`, `in_learning`, `in_similarity`, `display_priority`). Vive en la
  fila del tipo y no en `engine/`, porque una constante `{ requires: "dependency" }`
  en el motor seria exactamente lo que el principio 9 prohibe. El motor sabe que un
  tipo tiene grupo y direccion; no sabe cuales.
- **`semantic_direction` es la pieza que hace correcto el recorrido.** Solo se
  materializa una direccion de cada par (no hay ni una arista `required_by`), asi que
  ir "hacia los fundamentos" es seguir las `forward` hacia adelante Y las `backward`
  hacia atras. Sin la columna habria que deducirlo del sufijo del codigo, que es
  adivinar. Resuelto en un sitio (`graph/traversal.ts:orientedIndex`) para que
  ninguna otra funcion tenga que acordarse.
- **`graph/` es puro y `graph/snapshot.ts` es el unico que habla con Postgres.** Eso
  compra tres cosas: los algoritmos se prueban con snapshots de cinco lineas sin base
  de datos, un analisis transitivo no puede degenerar en N+1, y el dia que el grafo no
  quepa en memoria lo que cambia esta acotado a dos ficheros.
- **La cache es por REVISION del grafo, no por TTL.** La revision es
  `max(graph_event.event_seq)` mas la ultima version de ruta (las rutas se editan sin
  pasar por el log de eventos). Un TTL serviria datos viejos dentro de su ventana y
  recalcularia cuando nadie ha cambiado nada; esto cuesta una consulta barata por
  peticion y garantiza que un merge se vea en la siguiente. Sin cron, sin cola, sin
  Redis. **Los tests tienen que llamar a `resetSnapshotCache()`**: los fixtures
  truncan con RESTART IDENTITY, asi que dos casos seguidos pueden producir la misma
  revision con grafos distintos.
- **El fundamento se deduce de la forma del grafo, sin columna nueva.** Se busco
  primero: `concept_kind` es una etiqueta, los dominios agrupan rutas y los bloques
  ordenan una ruta — ninguno afirma "esto es un fundamento". Lo que si lo afirma es
  ser sumidero de dependencias con algo apoyado encima. La segunda condicion es la que
  evita que un concepto recien creado y sin conectar aparezca como cimiento: un nodo
  aislado no es un suelo. Si algun dia hace falta marcarlo a mano, es una columna
  booleana y `foundationIds` pasa a mirarla tambien.
- **La distancia se dice en SALTOS, no en un nivel del 1 al 5.** Saltos es lo que se
  mide; una escala pedagogica seria precision inventada — que Docker este a tres
  saltos del kernel no dice cuanto cuesta aprenderlo. Igual con la afinidad: hay
  puntuacion interna para ordenar y **no se ensena como porcentaje**, porque ninguno
  de sus ocho factores respaldaria un "87% de similitud".
- **Los nombres matematicos no se le ensenan a nadie.** Betweenness, closeness y
  PageRank se calculan y se convierten en una etiqueta legible (`fundamental`, `puente
  entre áreas`, `muy conectado`, `especializado`). Los numeros solo salen por
  `GET /graph/metrics`, que existe para entender el grafo y no para pintar una ficha.
  Los umbrales son PERCENTILES del grafo actual: un grado de 12 es enorme en 200
  conceptos y anecdotico en 20.000.
- **"Que conceptos unen áreas distintas" no lo contesta ninguna metrica de grafo.**
  El área no es una propiedad del nodo desde la 0014: esta en las rutas que lo usan.
  De ahi que `connector` mire tambien `domainSpread`, que se cuenta por usos.
- **Un camino derivado NO es una ruta de aprendizaje, y no se mezclan en el modelo.**
  Una ruta la escribe una persona, tiene bloques, autoria y revision; un camino es una
  consecuencia de las aristas y se recalcula solo. Endpoints distintos, tipos
  distintos, y `origin: "derived"` en la respuesta. Confundirlos convertiria "el grafo
  sugiere" en "alguien recomienda".
- **La ficha no muestra dos veces los mismos nodos.** Cada bloque responde una
  pregunta distinta (antes / depende de / continua con / relacionado con / explorar), y
  cuando "antes" y "depende de" coinciden —pasa en cualquier concepto sin profundidad,
  y son mayoria— **lo decide el servidor** (`prerequisites.sameAsDependencies`) y la
  interfaz obedece. Es la misma politica que los permisos de una propuesta: una regla
  duplicada en el cliente acaba discrepando.
- **`GET /concepts/:slug/insight` no devuelve las aristas ni los usos en rutas.** Ya
  los da `GET /concepts/:slug`; mandarlos dos veces es pedir que las dos copias
  discrepen. Lo que viaja son los agregados que no se pueden calcular sin el grafo
  completo.
- **El analisis se pide APARTE y falla en silencio.** Si no responde, la ficha y la
  ruta se leen igual: es un complemento derivado, no contenido. Mismo criterio que la
  miga de pan de la fase 8, y el motivo por el que no esta en el `Promise.all` del
  contenido.
- **`equivalent_to` es editorial y nadie la infiere.** Dos conceptos con vecinos
  identicos siguen siendo dos hasta que una persona firme que son el mismo, y esa
  firma pasa por revision. No sustituye a `concept_version.aliases`, que son otros
  nombres del MISMO registro; y no es "es alternativa a" (dos cosas entre las que se
  elige) ni "se compara con" (dos cosas que se contrastan). En la ficha se pinta
  arriba, junto a los alias, y **por eso se excluye del listado de conexiones**: es
  identidad, no una relacion mas.
- **Una perspectiva del mapa es un preajuste del filtro que ya existia**, no un
  mecanismo nuevo, y se resuelve en el cliente con la metadata de `/relation-types`:
  cambiar de perspectiva no pierde el contexto ni espera a la red. Con una puesta, los
  conceptos sin arista visible se ocultan — si no, "Comparaciones" seria doscientos
  puntos sueltos, la nube que las perspectivas existen para evitar.
- **El mini-grafo de la ficha no usa Cytoscape.** La fase 6 lo movio a carga diferida
  porque era la mitad del peso inicial; meterlo en la pagina que mas se lee desharia
  esa decision entera. Con ocho vecinos no hace falta motor de layout: anillo y SVG
  plano. Lo que si se reutiliza es la gramatica de `relationStyle`, la misma del mapa
  y la portada.
- **La frase determinista se compone en el cliente** (`relationSemantics.ts`): es
  texto, y sus plantillas viven donde vive el resto del idioma de la interfaz. Sin IA
  y sin coste — mismo grafo, misma frase.
- **Indices que faltaban** (0028): `relation_version (target, type) WHERE published`,
  porque la mitad del analisis va en direccion inversa y `uniq_published_relation`
  solo sirve para el origen; y `learning_path_block_concept (concept_id)`, que es el
  contrario del que ya existia.
- **Lo que NO se hizo:** no hay job, cron ni tabla de metricas precalculadas. Con 195
  conceptos y 209 aristas, Brandes son decenas de miles de operaciones y todo cabe en
  una peticion. Añadir infraestructura para eso seria resolver un problema que no
  existe; cuando exista, la salida documentada es materializar la centralidad al
  cerrar un merge, sin tocar la forma del snapshot.

### Decisiones de la fase 7: cuentas y solo lectura

- **La frontera es leer / escribir, no publico / privado.** Todo lo que
  consultaba el frontend sigue siendo anonimo, incluidas **las propuestas con su
  informe y sus revisiones**. El principio 3 afirma que nada se publica sin
  revisarse, y esa afirmacion solo es comprobable si se ve desde fuera. Lo unico
  que cambio de lado es `GET /users`: quien tiene acceso y con que rol es
  informacion de la organizacion, no catalogo del grafo.
- **`POST /proposals/:id/validate` exige sesion aunque no toque el grafo**:
  reescribe `validation_report` y hace trabajar al motor. Leer el informe
  guardado sigue siendo publico.
- **Sesion en tabla, no JWT.** Un JWT no se puede revocar: salir o cambiar la
  contrasena no apagaria un token ya emitido. Con una fila, salir la borra y el
  token muere en la peticion siguiente. El coste es una consulta por peticion, y
  se paga a gusto.
- **Se guarda el hash del token**, sin sal: son 256 bits aleatorios, no una
  contrasena elegida por una persona, asi que no hay diccionario que probar.
- **scrypt de `node:crypto`, sin dependencias.** bcrypt y argon2 son modulos
  nativos que hay que compilar en cada maquina; scrypt esta en la biblioteca
  estandar y es una KDF con coste de memoria. Los parametros van dentro del
  propio hash para poder endurecerlos sin invalidar lo guardado.
- **`SameSite=Lax` es la defensa CSRF**, y por eso no hay token anti-CSRF: el
  navegador no adjunta la cookie en un POST nacido en otro sitio, asi que la
  peticion falsificada llega como anonima y muere en el 401.
- **Una sesion invalida no rompe la lectura.** Se ignora y la peticion sigue como
  anonima. Devolver 401 a quien iba a leer un articulo, porque su cookie caduco
  anoche, seria castigarle por haber tenido cuenta. Esto cambia el contrato
  anterior, donde una `X-User-Id` mala rompia hasta las rutas publicas.
- **`password_hash` es NULLABLE**, y eso significa "no puede entrar". Las cuentas
  anteriores a la migracion quedan asi, y es tambien como se retira el acceso sin
  borrar la autoria — que no se puede borrar: la referencian las versiones.
- **Sin registro publico.** Las cuentas las crea un admin. El flujo de revision
  supone que detras de cada propuesta hay alguien conocido.
- **En la vista anonima las acciones desaparecen, no se deshabilitan.** Es la
  excepcion deliberada a "cuando una accion no se puede, se dice por que": esa
  regla vale para quien tiene cuenta y le falta un permiso concreto. Un cartel de
  «entra para editar» en cada articulo seria ruido para quien vino a leer.
- **Una ruta de edicion abierta sin sesion no redirige**, explica. Redirigir
  borraria de la barra lo que la persona pedia y volver ahi despues de entrar
  dejaria de ser posible.
- **`Generated<Timestamp>` no se puede escribir.** `Generated<T>` es
  `ColumnType<T, T|undefined, T>`, y anidarlo sobre `Timestamp` — que ya es un
  `ColumnType` — deja el tipo de actualizacion sin desenvolver. En `user_session`
  las tres marcas de tiempo son `Timestamp` a secas, que ya admite omitirlas al
  insertar. El resto del esquema lo conserva porque esas columnas nunca se
  escriben.

### Decisiones de la revision de seguridad (migracion 0027)

Informe completo en
[docs/security-review-2026-08.md](docs/security-review-2026-08.md). Lo que hay
que saber para no deshacerlo sin querer:

- **El username y el email comparten espacio de nombres, porque el login acepta
  los dos.** De ahi salen las tres reglas de la 0027: unicidad sobre
  `lower(username)` y `lower(email)`, y un CHECK que obliga al email a tener
  forma de email. La unicidad de la 0001 era `UNIQUE` por columna y sensible a
  mayusculas, es decir, **no comparaba como comparaba el login**: cualquiera con
  cuenta podia ponerse como email el username de otra persona, hacer que la
  consulta casara dos filas y dejar a la victima recibiendo un 401 con su
  contrasena correcta. No era escalada — el rol sale de la fila encontrada — pero
  si una denegacion de servicio autoservida contra cualquier cuenta.
- **La expresion del email es laxa a proposito.** No comprueba que la direccion
  exista; comprueba que NO PUEDA SER UN USERNAME. Los usernames son slugs, asi
  que con exigir la arroba y un punto los dos espacios quedan separados. Endurecer
  esa expresion no compra nada y rechaza direcciones validas.
- **Los `UNIQUE` viejos se conservan bajo los nuevos.** Son redundantes, pero los
  mensajes de `translateDatabaseError` estan escritos contra
  `app_user_username_key` y `app_user_email_key`. Cuestan una escritura por alta
  de cuenta, que es una operacion de administracion.
- **El limitador de login consulta sus dos cubos en momentos distintos**, y esa
  asimetria es la decision, no un descuido: el de IP **antes** de verificar nada
  (protege la CPU del scrypt), el de identificador **solo despues** de que la
  contrasena resulte incorrecta. Consultarlo antes convertia el limite en un arma
  — diez intentos y la cuenta propietaria fuera un cuarto de hora, sin necesidad
  de tener cuenta. Quien acierta su contrasena no pasa por ese cubo, asi que
  llenarlo ya no cierra ninguna puerta. **Si alguien vuelve a mover
  `assertIdentifierAllowed` delante del intento, reabre el agujero.**
- **El seed exige `SEED_PASSWORD` con `NODE_ENV=production`** y sale con codigo 1
  si falta. Siembra una cuenta admin y su contrasena por defecto esta en el
  repositorio; ademas esa cuenta es `is_protected` (0022), asi que ningun otro
  admin podria cambiarsela desde la aplicacion. La comprobacion vive en el seed y
  **no** en `config.ts`: arrancar la API en produccion sin esa variable es
  legitimo, y un secreto obligatorio que casi nadie usa acaba copiado del ejemplo.
  Solo se dispara si de verdad hay cuentas que crear, asi que volver a sembrar
  sigue siendo silencioso.
- **La auditoria no se escribe sin autenticar.** `/admin/system-status` anotaba el
  rechazo de cualquiera, incluido el anonimo, antes de lanzar el 403: era una
  escritura sin sesion y un bucle anonimo hacia crecer `admin_audit_log` sin
  techo. Ahora solo se anota a quien tiene cuenta.
- **Las guardas de ruta comparan con el separador incluido.** `startsWith(root)` a
  secas acepta `/var/content-otro` dentro de `/var/content`. Vale para
  `contentStore.pathFor` y para cualquier otra que se escriba.
- **`set_real_ip_from` en vez de creerse `CF-Connecting-IP` de cualquiera.** La
  version anterior se apoyaba en que el puerto solo escucha en loopback, y esa
  premisa es una variable de entorno (`PHOENIX_BIND_ADDRESS`). Con la lista de
  fuentes, cambiarla degrada a perder la IP real en vez de confiar en una falsa.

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
- **Las cuentas de test comparten un unico hash de contrasena**, derivado una vez
  por proceso. `setupFixtures` corre en cada `beforeEach` y scrypt es caro a
  proposito: derivarlo por usuario y por test anadiria decimas a cada uno sin
  comprobar nada.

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
  rutas. Sobre el hash y no sobre history para que recargar en `/conceptos/tcp`
  funcione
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
- **`GET /graph`** devuelve nodos y aristas de golpe, con el grado
  de cada nodo, porque la vista mapa de la fase 5 no debe hacer N peticiones.
- **`supersedeVersion` filtra por `status = 'published'`** para ser idempotente y
  para no poder "resucitar" una version deprecada convirtiendola en superada.

### Internacionalizacion

**Ninguna funcionalidad nueva puede introducir texto visible para el usuario
directamente en el codigo. Todo texto de interfaz traducible debe añadirse al
sistema i18n para todos los locales soportados.** Los catalogos viven en
`frontend/src/i18n.tsx`: añade la misma clave a `es` y `en` y ejecuta
`npm run i18n:check` (tambien incluido en `npm run check`).

El locale de interfaz solo decide presentacion y lecturas. Toda escritura debe
incluir el locale de contenido explicitamente. `edit_concept` lo conserva en
`payload.locale` y `proposal.content_locale`; los campos estructurales se editan
solo en el español canonico. Un campo traducible nuevo debe añadirse a la tabla
de traduccion versionada, parser/API, lectura localizada y worker.

Las traducciones automaticas llevan `manually_edited = false`. Una correccion
humana registra exactamente los campos tocados en `manual_fields`, gana al
persistir incluso frente a un job antiguo y alimenta el glosario cuando corrige
un nombre. Al cambiar el original, esos campos se conservan como `needs_review`,
pero el worker puede regenerar el resto: corregir `name` no congela `summary` ni
`body`. Las filas manuales anteriores a 0030 protegen todos sus campos porque no
existe historial fiable para deducir cuales corrigio una persona. La navegacion
solo lee traducciones persistidas; no llama al traductor en tiempo real.

### Pipeline de traduccion (migracion 0038)

Documentacion completa en
[docs/translation-pipeline.md](docs/translation-pipeline.md). Lo que no se puede
deshacer sin querer:

- **La causa raiz era el contrato del proveedor, no el prompt.** La API de
  LibreTranslate es `{q, source, target}`: todo el contexto que el codigo
  construia se descartaba antes de la peticion. Por eso hay un proveedor nuevo
  (`providers/anthropic.ts`) y no solo un prompt mejor. LibreTranslate se
  conserva como respaldo sin coste y sigue sin poder desambiguar nada.
- **Se traduce UNA entidad por peticion, con todos sus campos juntos.** Es lo que
  evita que el titulo y el cuerpo elijan dos traducciones del mismo termino.
- **El glosario es AYUDA CONTEXTUAL, nunca sustitucion.** Las migraciones 0032 a
  0036 fueron añadiendo frases de un texto concreto y aplicandolas como reemplazo
  ciego en todos los demas; la 0038 las retira. Solo entran terminos, con ambito
  (`global` -> `space` -> `domain`, gana el mas especifico) y filtrados a lo que
  de verdad aparece en el texto.
- **Dos estrategias de proteccion, y la diferencia importa.** Marcadores para lo
  estructural (codigo, URLs, rutas, `[[slug]]`), que debe volver byte a byte;
  instruccion + comprobacion posterior para los nombres propios (HTTP/3, QUIC),
  porque enmascarar una palabra dentro de una frase le quita al modelo lo que
  necesita para concordarla.
- **La validacion posterior es determinista y barata.** Sin segunda llamada de
  IA. Un `error` marca `needs_review`; un `warning` solo se anota. El glosario
  solo se comprueba en expresiones de varias palabras: las de una tienen
  sinonimos legitimos y generarian falsos positivos a mansalva.
- **`reviewed` es el quinto estado y no es redundante:** generada y confirmada
  por una persona. No hay estado `failed` en la traduccion — cuando el proveedor
  falla no se escribe contenido, asi que el fallo vive en `translation_job`.
- **La memoria de traduccion solo guarda lo humano.** Si guardara lo generado,
  propagaria sus propios errores y los volveria permanentes. Solo el NOMBRE de un
  concepto alimenta glosario y memoria: un resumen entero convertido en regla
  global es exactamente como se contaminan textos que no vienen a cuento.
- **La cache es por hash del origen.** Contenido sin cambios no vuelve a costar
  tokens. La regeneracion la invalida a proposito poniendo
  `source_hash = 'pending-regeneration'`; sin eso el worker se saltaria el
  trabajo que se le acaba de pedir.
- **`translations:regenerate` NO traduce: encola.** Reutiliza la cola y el worker
  que ya existian, que es lo que permite el control de coste por lotes. Nunca
  toca `manual` ni `reviewed` salvo con `--force-human`.
- **Los estados legibles viven en `translation/status.ts`.** Estaban repetidos
  como literales en diez consultas, y cada una era una oportunidad de olvidarse
  de `reviewed` y dejar invisible una traduccion aprobada.
