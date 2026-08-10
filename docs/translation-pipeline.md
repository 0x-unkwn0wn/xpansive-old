# Pipeline de traduccion

Como Xpansive traduce su contenido, por que se rediseño y como operarlo.

---

## Causa raiz de la mala calidad anterior

El proveedor era **LibreTranslate** (motor Argos), cuya API es
`POST /translate {q, source, target}`.

`TranslationProvider.translate(text, source, target)` no tenia ningun parametro
por el que pasar contexto. El codigo *construia* un prompt de sistema, un
`entityType`, un `field`, un `style`, un glosario y unas pistas linguisticas
—y los **descartaba** antes de la peticion, porque no habia donde ponerlos—.
El traductor recibia una frase suelta y nada mas.

De ahi salen todos los sintomas:

| Sintoma real | Por que ocurria |
| --- | --- |
| `packet` -> `package` | «paquete» es ambiguo. Sin saber que el texto habla de redes no hay forma de elegir. |
| `request methods` -> algo sin sentido | «métodos de petición» traducido palabra a palabra, sin saber que es HTTP. |
| `QUIC streams` -> `QUIC flows` | «flujo» es `flow` en general y `stream` en HTTP/2 y HTTP/3. |
| `universal TCP dependent` | Calco sintactico del español; el motor no reestructura la frase. |
| `Interpreting the Destination` | Los titulos se traducian literalmente; nada decia que podian adaptarse. |

El intento anterior de arreglarlo fue añadir entradas al glosario **frase a
frase** (migraciones 0032 a 0036) y aplicarlas como **sustitucion ciega** con
marcadores. Eso empeoraba el problema: `por encima -> at a higher layer` es
correcto en un parrafo de HTTP y absurdo en cualquier otro, y se aplicaba en
todos. Esas entradas las retira la 0038.

---

## Arquitectura

```
                      ┌──────────────────────────────────────────┐
  translation_job ───▶│ worker.ts                                │
   (cola existente)   │   1. ¿cambio el origen? (source_hash)    │──▶ no: no gasta nada
                      │   2. context.ts   espacio / area /       │
                      │                   concepto / vecinos     │
                      │   3. glossary.ts  global+espacio+dominio │
                      │   4. memory.ts    coincidencias exactas  │
                      │   5. protect.ts   codigo, URLs, [[slug]] │
                      │   6. prompt.ts    reglas + contexto      │
                      │   7. provider     UNA llamada, JSON      │
                      │   8. protect.ts   restaurar (o fallar)   │
                      │   9. validate.ts  comprobaciones baratas │
                      │  10. escribir     respetando lo humano   │
                      └──────────────────────────────────────────┘
```

Ficheros, todos en `backend/src/translation/`:

| Fichero | Responsabilidad |
| --- | --- |
| `prompt.ts` | Reglas, contexto y esquema de respuesta. **Puro**, sin red ni base de datos. |
| `context.ts` | Reune espacio, area, clasificacion y vecinos desde el grafo. |
| `glossary.ts` | Glosario con ambito y seleccion de lo que aparece en el texto. |
| `memory.ts` | Memoria de traduccion: reutilizacion exacta y ejemplos. |
| `protect.ts` | Marcadores para codigo, URLs, rutas y enlaces. |
| `validate.ts` | Comprobaciones deterministas. Sin IA. |
| `translator.ts` | Orquesta los pasos 4-9 de una entidad. |
| `providers/` | `anthropic.ts`, `libretranslate.ts` y la eleccion. |
| `worker.ts` | Cola, persistencia y precedencia humana. |
| `regenerate.ts` | CLI de regeneracion. |
| `audit.ts` | CLI de auditoria. |

---

## El prompt

El de sistema declara prioridades explicitas —**precision tecnica > significado
> terminologia de documentacion > naturalidad > fidelidad literal**— y las reglas
que estaban en el encargo: traducir significado y no palabras, no traducir
identificadores ni comandos ni protocolos, conservar Markdown y codigo, no
inventar, no resumir, no expandir, no simplificar, resolver ambigüedad por
contexto y evitar calcos.

Se añaden reglas por tipo de campo solo si el campo aparece:

- **`title`** — puede adaptarse idiomaticamente («Interpretando el destino» en
  contexto DNS es *Resolving the Destination*, no *Interpreting the Destination*).
- **`name`** — usar el nombre establecido; nunca acuñar uno nuevo.
- **`body`** — conservar todos los parrafos, encabezados y listas.

El prompt de sistema es **identico para todas las entidades del mismo tipo**, y
va marcado con `cache_control`: la segunda peticion en adelante lo lee de cache.

## El contexto que viaja

```
Space: Informática
Domain: Redes, Seguridad
Concept: HTTP/3
Concept kind: protocol
Related concepts: QUIC (uses), TCP (compares_with), TLS (requires)
Content type: educational technical explanation
Source language: Spanish
Target language: English
```

**Compacto a proposito.** Los vecinos van por nombre y tipo de arista, nunca con
su ficha; el maximo son ocho. El glosario se filtra a los terminos que de verdad
aparecen. La memoria aporta seis ejemplos como mucho.

El area y el espacio de un concepto se deducen de **las rutas que lo estudian**
(un concepto no pertenece a ningun dominio desde la 0014), que es la misma
respuesta que da `usedIn` en su ficha.

---

## Glosario

Tres capas que se apilan, gana la mas especifica:

```
global  ->  espacio de conocimiento  ->  dominio
```

Tabla `translation_glossary`, con `scope_type` (`global`/`space`/`domain`),
`scope_id`, `kind` (`term`/`protected`) y `note`.

**Es ayuda contextual, no sustitucion.** El texto de origen llega al traductor
intacto; el glosario viaja aparte como preferencia, con su nota. `request`
significa cosas distintas fuera de HTTP y quien decide sigue siendo el contexto.

### Añadir un termino

```sql
-- Global
INSERT INTO translation_glossary (source_locale, target_locale, source_text, target_text, note)
VALUES ('es', 'en', 'paquete', 'packet', 'En redes es packet, nunca package.');

-- Solo para un dominio
INSERT INTO translation_glossary (source_locale, target_locale, source_text, target_text, scope_type, scope_id)
VALUES ('es', 'en', 'marco', 'frame', 'domain', (SELECT id FROM domain WHERE code = 'redes'));
```

`source_text` se guarda **siempre en minusculas** (la busqueda compara asi).

### Terminos protegidos

`kind = 'protected'` significa «no se traduce nunca»: `source_text` y
`target_text` solo se diferencian en las mayusculas, y `target_text` guarda la
grafia canonica (`HTTP/3`, `POSIX`, `PostgreSQL`).

```sql
INSERT INTO translation_glossary (source_locale, target_locale, source_text, target_text, kind)
VALUES ('es', 'en', 'grpc', 'gRPC', 'protected');
```

**No se enmascaran con marcadores**, y eso es deliberado: son palabras dentro de
una frase, y un marcador opaco le quitaria al modelo la informacion que necesita
para concordar el articulo o la preposicion. Se le indican en el prompt y se
comprueba despues que siguen ahi.

Lo que **si** se enmascara con marcadores (`protect.ts`) es lo estructural, que
tiene que volver byte a byte: bloques de codigo, codigo en linea, URLs, rutas de
fichero y enlaces `[[slug]]`. Si un marcador no vuelve, el job falla y la
traduccion anterior se queda como estaba.

---

## Memoria de traduccion

Tabla `translation_memory`. Busqueda exacta por hash del texto normalizado
(espacios colapsados, minusculas). **Solo entra lo humano** (`manual` o
`reviewed`): si guardara lo generado, propagaria sus propios errores.

Se usa de dos formas:

1. **Reutilizacion exacta** — si la expresion ya la tradujo una persona, se
   aplica sin llamar al proveedor. Coste cero.
2. **Referencia en el prompt** — hasta seis coincidencias cortas viajan como
   ejemplo terminologico.

Se alimenta sola de las correcciones de nombre (`PATCH
/concepts/:slug/translations/:locale` y `edit_concept` con locale no español):
el nombre de un concepto es un par inequivoco de dos palabras firmado por una
persona. **Los resumenes y los cuerpos NO alimentan glosario ni memoria** —
convertir una frase entera en regla global es exactamente como el glosario acaba
contaminando textos que no vienen a cuento.

---

## Validacion determinista

Despues de traducir, `validate.ts` corre comprobaciones baratas. **No hay una
segunda llamada de IA.**

| Codigo | Severidad | Que comprueba |
| --- | --- | --- |
| `empty` | error | Campo vacio |
| `placeholder_leftover` | error | Quedo un marcador sin restaurar |
| `code_lost` | error | Desaparecio o cambio codigo protegido |
| `markdown_fences` | error | Delimitadores de bloque descuadrados |
| `protected_term_lost` | error | Desaparecio un protocolo o acronimo |
| `numbers_lost` | error | Se perdieron numeros o versiones |
| `length_anomaly` | error | Longitud fuera de [0.45, 2.4] |
| `language_contamination` | error | Tres o mas marcadores de español en ingles |
| `untranslated` | error | Identica al original |
| `markdown_headings` | warning | Encabezados descuadrados |
| `length_drift` | warning | Longitud fuera de [0.65, 1.7] |
| `language_residue` | warning | Indicios sueltos de español |
| `glossary_miss` | warning | Falta un termino de glosario **de varias palabras** |

Un `error` marca la traduccion como **`needs_review`**; un `warning` se anota en
`quality_flags` y no bloquea. La linea esta ahi para que la capa no sea inutil
por exceso de celo: el glosario solo se comprueba en expresiones de varias
palabras porque las de una tienen sinonimos legitimos demasiado a menudo.

---

## Estados y transiciones

| Estado | Significado | ¿Lo regenera el worker? |
| --- | --- | --- |
| `published` | Generada y sin hallazgos. Es la que se sirve. | Si |
| `needs_review` | Generada, con hallazgos de validacion. | Si |
| `manual` | Corregida por una persona. | **Nunca** |
| `reviewed` | Generada y confirmada por una persona. | **Nunca** |

**No hay estado `failed` en la traduccion**, y es deliberado: cuando el proveedor
falla no se escribe contenido, asi que no hay fila que marcar. El fallo vive en
`translation_job.status`, que si tiene `failed`.

```
              (contenido nuevo o cambiado)
                        │
                        ▼
      ┌──────── traducir ────────┐
      │                          │
  sin hallazgos            con hallazgos
      │                          │
      ▼                          ▼
  published ◀──regenerar──▶ needs_review
      │                          │
      └──── correccion humana ───┘
                   │
                   ▼
         manual  ──confirmacion──▶  reviewed
                   │
                   └─ el worker ya no las toca
```

La precedencia humana se comprueba **dos veces**: al leer (los campos en
`manual_fields` se conservan) y al escribir, dentro de la transaccion y con
`FOR UPDATE` (por si alguien corrige entre medias).

**Precision importante**: `manual_fields` es por campo. Corregir `name` no
congela `summary` ni `body` — el worker regenera lo demas y conserva lo tuyo.

---

## Que dispara una traduccion

Solo cuatro cosas, y **navegar no es ninguna**:

1. Se crea un concepto o una ruta (merge de la propuesta).
2. Cambia el contenido original (nueva version).
3. Se pide una regeneracion (`translations:regenerate`).
4. Se reintenta un job fallido.

La lectura solo consulta traducciones **ya persistidas**. Visitar una ficha nunca
provoca una llamada al proveedor.

## Cache: cuando NO se traduce

`concept_version_translation.source_hash` guarda el sha256 del contenido
original. Si coincide con el actual y el estado no es `needs_review`, el worker
**no llama al proveedor**. Contenido sin cambios no vuelve a costar tokens.

La regeneracion invalida esa cache poniendo `source_hash = 'pending-regeneration'`
en las filas elegidas; sin eso, el worker se saltaria el trabajo que la
regeneracion acaba de pedir.

---

## Operacion

### Traducir la cola

```bash
npm run translate          # una pasada
npm run translate:watch    # en bucle
```

### Auditar lo que ya hay

No gasta un token y no modifica nada.

```bash
npm run translations:audit -- --locale=en
npm run translations:audit -- --locale=en --severity=error
npm run translations:audit -- --locale=en --json > informe.json
```

Salida:

```
locale          en
scanned         195
clean           142
with warnings   38
with errors     15

hallazgos por tipo:
  protected_term_lost     11
  language_residue         9
  ...
```

### Regenerar

```bash
# Ver que pasaria, sin escribir nada
npm run translations:regenerate -- --locale=en --dry-run

# Un lote de 50
npm run translations:regenerate -- --locale=en --limit=50

# Acotado
npm run translations:regenerate -- --locale=en --domain=redes
npm run translations:regenerate -- --locale=en --space=computer-science
npm run translations:regenerate -- --locale=en --concept=http-3

# Encolar y procesar en el mismo proceso
npm run translations:regenerate -- --locale=en --limit=10 --run
```

| Flag | Efecto |
| --- | --- |
| `--dry-run` | Solo informa. **No escribe en la base de datos.** |
| `--limit=N` | Como mucho N entidades. Es el control de coste. |
| `--locale=en` | Locale destino (por defecto `en`). |
| `--space=`, `--domain=`, `--concept=` | Acotan la seleccion. |
| `--only-generated` / `--skip-needs-review` | Deja fuera tambien `needs_review`. |
| `--run` | Procesa lo encolado sin abrir otra terminal. |
| `--force-human` | **PELIGROSO.** Regenera encima de `manual` y `reviewed`. |

Por defecto: `published` y `needs_review` se regeneran; `manual` y `reviewed`
**nunca**, ni siquiera en una regeneracion masiva.

El resumen de `--dry-run`:

```
locale                en
found                 195
eligible              148
skipped manual        31
skipped reviewed      16
would regenerate      148

(dry-run: no se ha escrito nada en la base de datos)
```

---

## Configuracion

| Variable | Por defecto | Para que |
| --- | --- | --- |
| `TRANSLATION_PROVIDER` | `auto` | `auto`, `ollama`, `anthropic` o `libretranslate`. |
| `ANTHROPIC_API_KEY` | — | Clave del proveedor con contexto. |
| `TRANSLATION_MODEL` | `claude-opus-5` | Modelo. `claude-haiku-4-5` es la opcion barata. |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | API local de Ollama. |
| `OLLAMA_MODEL` | `qwen3:4b-instruct` | Modelo local con contexto. |
| `TRANSLATION_URL` | `http://127.0.0.1:5000` | LibreTranslate local. |
| `TRANSLATION_BATCH_SIZE` | `5` | Jobs por pasada del worker. |
| `TRANSLATION_TIMEOUT_MS` | `120000` | Tope por peticion. |
| `TRANSLATION_MAX_ATTEMPTS` | `5` | Intentos antes de dar el job por fallido. |

`auto` intenta Ollama primero y usa Anthropic como fallback si Ollama falla y
existe `ANTHROPIC_API_KEY`. En producción, Compose levanta Ollama y descarga el
modelo antes de iniciar el backend. LibreTranslate se elige de forma explícita;
no forma parte de la cadena automática.

### Sobre el proveedor

**LibreTranslate se conserva** como proveedor local explícito, pero no puede
alcanzar la calidad que el pipeline persigue: su API no admite prompt, contexto,
glosario ni salida estructurada. Con LibreTranslate el pipeline sigue
protegiendo el codigo y validando el resultado —marcara `needs_review` mucho mas
a menudo—, pero la desambiguacion por contexto simplemente no ocurre.

**El modelo es configurable por coste.** El valor por defecto es el modelo
general; si el gasto aprieta, `TRANSLATION_MODEL=claude-haiku-4-5` es
sustancialmente mas barato. La decision es de quien despliega, no del codigo.

---

## Observabilidad

Cada job cerrado emite una linea JSON:

```json
{"event":"translation_completed","jobId":"...","entityType":"concept",
 "entityId":"...","sourceLocale":"es","targetLocale":"en","outcome":"translated",
 "provider":"anthropic:claude-opus-5","model":"claude-opus-5","status":"published",
 "qualityFlags":[],"reusedFromMemory":1,"inputTokens":1840,"outputTokens":612,
 "durationMs":4210}
```

Y se persiste en `translation_job`: `provider`, `model`, `input_tokens`,
`output_tokens`, `duration_ms`, `finished_at`.

**Nunca se registra**: la clave de API, el prompt completo, el contenido
traducido ni ningun token de sesion.

---

## Fallos del proveedor

Si el proveedor falla, o devuelve una respuesta que no cumple el esquema, o
pierde un marcador protegido:

1. **No se escribe nada.** El original no se toca y la traduccion anterior sigue
   servida.
2. El job vuelve a `pending` con espera exponencial (2, 4, 8… hasta 60 minutos)
   y guarda el motivo en `last_error`.
3. Tras `TRANSLATION_MAX_ATTEMPTS` pasa a `failed` y deja de reintentarse.

---

## Tests

```bash
npm run db:up                       # los tests del backend necesitan Postgres
npm test                            # todo
npx vitest run test/translation.test.ts        # pipeline puro, sin base de datos
npx vitest run test/translationWorker.test.ts  # worker y CLIs contra Postgres
```

**Ningun test llama al proveedor de verdad**: siempre se simula. Lo que se
comprueba es lo que el pipeline garantiza —contexto entregado, codigo intacto,
protocolos vivos, correcciones humanas respetadas, `--dry-run` inocuo— y no lo
que un modelo concreto decide escribir, que no es determinista.

---

## Limitaciones conocidas

- **Solo `es -> en`.** El pipeline es agnostico, pero el glosario y las reglas de
  contaminacion linguistica estan escritas para ese par.
- **La memoria es de coincidencia exacta.** No hay similitud semantica, y es
  deliberado: eso pedia embeddings y una base vectorial.
- **Las rutas no tienen precedencia humana por campo** como los conceptos: su
  `manual_fields` existe, pero la interfaz solo permite corregir el nombre de un
  concepto. Corregir una ruta hoy se hace por propuesta.
- **`glossary_miss` solo mira expresiones de varias palabras.** Es el precio de
  no inundar de falsos positivos.
- **El seed del glosario es pequeño** (~50 terminos y ~69 protegidos) y esta
  pensado para crecer con las correcciones humanas, no de golpe.
