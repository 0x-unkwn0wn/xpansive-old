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
| Grafo | Cytoscape.js (o react-flow) | Decision pendiente de la fase 5; documentar el por que |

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
4. ⬜ Motor de validacion enchufado al flujo de propuestas.
5. ⬜ Frontend: selector de usuario simulado, vista articulo, vista mapa.
6. ⬜ Pulido: errores consistentes, README de arranque local.

## Convenciones de trabajo

- **Tests** para las reglas de validacion: al menos uno por regla, con caso
  positivo y negativo. Es la parte con mas logica y mas riesgo de bugs sutiles.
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

### PENDIENTE DE DECISION: uniq_published_relation cubre la historia

`uniq_published_relation` es un indice sobre `relation_version` con
`WHERE status = 'published'`. Cubre TODAS las versiones publicadas, no solo la
vigente. Como las versiones son historia inmutable, una version antigua reserva
su trio para siempre. Resultado: no se puede anadir una fuente a una relacion,
ni volver a un tipo ya usado, ni recrear una arista deprecada.

Es un choque entre dos decisiones del diseno, no un bug del codigo: "las
versiones son inmutables" y "solo una version publicada por trio" no pueden
cumplirse a la vez si `published` significa "lo estuvo alguna vez".

Opciones, sin aplicar ninguna hasta que se decida:

1. **Marcar la version superada como no publicada** al mover el head (por
   ejemplo con un estado `superseded`). Hace que el indice signifique lo que
   parecia querer decir: una sola version *vigente* por trio. Coste: toca el DDL
   y obliga a aplicar el mismo criterio a los conceptos, por coherencia.
2. **Mover la restriccion a `relation_head`**, para que solo mire lo vigente.
   Coste: no se puede expresar como indice unico simple, hace falta un trigger.
3. **Aceptarlo** y documentar que una arista deprecada no se puede reafirmar.
   Coste: no hay forma de deshacer una deprecacion por error, y las relaciones
   no pueden ganar fuentes.

Recomendacion: la 1, porque es la unica que deja el modelo coherente sin anadir
triggers. Pero cambia la semantica de `status` en las versiones, asi que es
decision del proyecto, no mia.

Mientras tanto: `relationMerge.assertTripleAvailable` lo detecta antes de
insertar y devuelve un 409 que explica la causa real. Hay tests que fijan el
comportamiento actual; si se cambia el esquema, hay que invertirlos.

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
