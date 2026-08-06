/**
 * Documento OpenAPI 3.1 escrito a mano.
 *
 * A mano y no generado a proposito: son pocas rutas, no anade dependencias, y
 * obliga a pensar el contrato en vez de publicar lo que salga del codigo. Se
 * sirve en GET /api/openapi.json.
 */
import { describeRules } from "../validation/registry.js";

const errorResponse = {
  type: "object",
  required: ["error"],
  properties: {
    error: {
      type: "object",
      required: ["code", "message"],
      properties: {
        code: { type: "string", example: "conflict" },
        message: { type: "string" },
        details: { type: "object", additionalProperties: true },
      },
    },
  },
} as const;

function jsonResponse(description: string, schema: unknown) {
  return { description, content: { "application/json": { schema } } };
}

const errorResponses = {
  "400": jsonResponse("La peticion no tiene la forma esperada.", errorResponse),
  "401": jsonResponse("Hace falta sesion, o las credenciales no valen.", errorResponse),
  "403": jsonResponse("El rol del usuario no permite la accion.", errorResponse),
  "404": jsonResponse("El recurso no existe.", errorResponse),
  "409": jsonResponse("Choca con el estado actual del grafo.", errorResponse),
  "429": {
    ...jsonResponse("Se han superado los intentos de acceso permitidos.", errorResponse),
    headers: {
      "Retry-After": {
        description: "Segundos que faltan para poder volver a intentarlo.",
        schema: { type: "integer", minimum: 1 },
      },
    },
  },
  "422": jsonResponse(
    "La validacion automatica bloquea el avance. Lleva el informe en details.report.",
    errorResponse,
  ),
  "500": jsonResponse("Error interno. El sobre es el mismo, sin detalles.", errorResponse),
} as const;

/**
 * Respuestas de una operacion, con el 500 puesto siempre.
 *
 * Cualquier ruta puede fallar de forma imprevista y el sobre es identico, asi
 * que anadirlo por construccion en vez de a mano en treinta sitios es la unica
 * forma de que no falte en alguno.
 */
function responses(
  declared: Record<string, unknown>,
): Record<string, unknown> {
  return { ...declared, "500": errorResponses["500"] };
}

const violation = {
  type: "object",
  required: ["rule", "severity", "message"],
  properties: {
    rule: { type: "string" },
    severity: { type: "string", enum: ["error", "warning"] },
    message: { type: "string" },
    context: { type: "object", additionalProperties: true },
  },
} as const;

const validationReport = {
  type: "object",
  description:
    "Resultado de la validacion automatica. errorCount > 0 bloquea la revision y el merge.",
  properties: {
    checkedAt: { type: "string", format: "date-time" },
    rulesRun: { type: "array", items: { type: "string" } },
    violations: { type: "array", items: violation },
    errorCount: { type: "integer" },
    warningCount: { type: "integer" },
    ok: { type: "boolean" },
  },
} as const;

const conceptSummary = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    slug: { type: "string", description: "Identidad publica, estable de por vida." },
    name: { type: "string" },
    aliases: { type: "array", items: { type: "string" } },
    summary: { type: "string", nullable: true },
    status: { type: "string", enum: ["published", "deprecated"] },
    versionNum: { type: "integer" },
    kind: {
      type: "object",
      nullable: true,
      properties: { code: { type: "string" }, label: { type: "string" } },
    },
  },
} as const;

const relationSummary = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    versionId: { type: "string", format: "uuid" },
    versionNum: { type: "integer" },
    status: { type: "string", enum: ["published", "deprecated"] },
    source: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        slug: { type: "string" },
        name: { type: "string" },
        status: { type: "string", enum: ["published", "deprecated"] },
      },
    },
    target: {
      type: "object",
      properties: {
        id: { type: "string", format: "uuid" },
        slug: { type: "string" },
        name: { type: "string" },
        status: { type: "string", enum: ["published", "deprecated"] },
      },
    },
    type: { type: "object", properties: { code: { type: "string" }, label: { type: "string" } } },
  },
} as const;

const learningPathSummary = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    domain: { type: "object", properties: { code: { type: "string" }, name: { type: "string" } } },
    title: { type: "string" },
    slug: { type: "string" },
    description: { type: "string" },
    difficulty: { type: "string", enum: ["beginner", "intermediate", "advanced"] },
    estimatedMinutes: { type: "integer", minimum: 1 },
    prerequisites: { type: "array", items: { type: "string" } },
    learningOutcome: { type: "string" },
    status: { type: "string", enum: ["draft", "published"] },
    blockCount: { type: "integer" },
    createdBy: { type: "object", properties: { id: { type: "string" }, username: { type: "string" } } },
    createdAt: { type: "string", format: "date-time" },
    updatedAt: { type: "string", format: "date-time" },
  },
} as const;

const learningPathDetail = {
  allOf: [
    { $ref: "#/components/schemas/LearningPathSummary" },
    {
      type: "object",
      required: ["totalBlocks", "totalConcepts", "blocks"],
      properties: {
        totalBlocks: { type: "integer" },
        totalConcepts: { type: "integer" },
        blocks: {
          type: "array",
          items: {
            type: "object",
            properties: {
              id: { type: "string", format: "uuid" },
              position: { type: "integer" },
              title: { type: "string" },
              intro: {
                type: "string",
                maxLength: 900,
                description:
                  "Introduccion editorial breve: por que toca abrir estos conceptos ahora. " +
                  "No explica el concepto ni sustituye su ficha.",
              },
              concepts: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    id: { type: "string", format: "uuid" },
                    role: { type: "string", enum: ["primary", "support"] },
                    position: { type: "integer", description: "Orden dentro del bloque." },
                    context: {
                      type: "string",
                      maxLength: 600,
                      description:
                        "Por que ESTE concepto en ESTA ruta. Es lo unico del enlace que " +
                        "pertenece a la ruta: la ficha del concepto la comparten todas las " +
                        "que lo estudien, asi que aqui va el encuadre y no una segunda " +
                        "explicacion.",
                    },
                    required: {
                      type: "boolean",
                      description: "false = se puede saltar sin perder el hilo de la ruta.",
                    },
                    concept: {
                      type: "object",
                      properties: {
                        id: { type: "string", format: "uuid" },
                        slug: { type: "string" },
                        name: { type: "string" },
                        type: {
                          type: "object",
                          nullable: true,
                          properties: { code: { type: "string" }, label: { type: "string" } },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  ],
} as const;

const proposal = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    kind: {
      type: "string",
      enum: [
        "create_concept",
        "edit_concept",
        "deprecate_concept",
        "create_relation",
        "edit_relation",
        "deprecate_relation",
        "create_path",
        "edit_path",
      ],
    },
    status: {
      type: "string",
      enum: [
        "open",
        "validating",
        "changes_requested",
        "approved",
        "rejected",
        "merged",
      ],
    },
    author: {
      type: "object",
      properties: { id: { type: "string" }, username: { type: "string" } },
    },
    payload: {
      description:
        "Entrada efimera: el diff que pidio el autor. No es fuente de verdad ni " +
        "tras el merge; el estado vigente vive en concept_head -> concept_version.",
    },
    targetConceptId: { type: "string", format: "uuid", nullable: true },
    targetConceptSlug: { type: "string", nullable: true },
    targetRelationId: { type: "string", format: "uuid", nullable: true },
    targetPathId: { type: "string", format: "uuid", nullable: true },
    baseVersionId: { type: "string", format: "uuid", nullable: true },
    versionState: {
      type: "object",
      required: ["baseVersionId", "baseVersionNum", "currentVersionId", "currentVersionNum", "isStale"],
      properties: {
        baseVersionId: { type: "string", format: "uuid", nullable: true },
        baseVersionNum: { type: "integer", nullable: true },
        currentVersionId: { type: "string", format: "uuid", nullable: true },
        currentVersionNum: { type: "integer", nullable: true },
        isStale: { type: "boolean" },
      },
    },
    diff: {
      type: "object",
      required: ["summary", "changes"],
      properties: {
        summary: { type: "string" },
        changes: { type: "array", items: {
          type: "object", required: ["field", "label", "before", "after"],
          properties: {
            field: { type: "string" }, label: { type: "string" },
            before: { oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }], nullable: true },
            after: { oneOf: [{ type: "string" }, { type: "array", items: { type: "string" } }], nullable: true },
          },
        } },
      },
    },
    validationReport: { ...validationReport, nullable: true },
    reviews: {
      type: "array",
      items: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          reviewer: {
            type: "object",
            properties: { id: { type: "string", format: "uuid" }, username: { type: "string" } },
          },
          decision: { type: "string", enum: ["approve", "request_changes", "reject"] },
          comment: { type: "string", nullable: true },
          createdAt: { type: "string", format: "date-time" },
        },
      },
    },
    canReview: { type: "boolean" },
    canMerge: { type: "boolean" },
    canEditPayload: { type: "boolean" },
    canRebase: { type: "boolean" },
    createdAt: { type: "string", format: "date-time" },
  },
} as const;

const domainParam = {
  name: "code",
  in: "path",
  required: true,
  schema: { type: "string" },
  description:
    'Codigo del dominio, p. ej. "cs". Un dominio agrupa RUTAS; los conceptos no ' +
    "pertenecen a ninguno y se piden en /concepts.",
} as const;

const idParam = {
  name: "id",
  in: "path",
  required: true,
  schema: { type: "string", format: "uuid" },
} as const;

export function buildOpenApiDocument(): Record<string, unknown> {
  return {
    openapi: "3.1.0",
    info: {
      title: "Xpansive API",
      version: "0.7.0",
      description:
        "Motor de conocimiento: conceptos con identidad estable, versionado " +
        "inmutable y flujo propuesta -> validacion -> revision -> merge.\n\n" +
        "**El estado vigente es público; la historia exige cuenta.** El grafo " +
        "publicado se consulta sin identificarse. Las propuestas y la historia " +
        "editorial exigen sesión; también proponer, revisar y fusionar: `POST /auth/login` deja una cookie " +
        "httpOnly que el navegador adjunta sola. Las cuentas no se registran: " +
        "las crea un admin con `POST /users`.\n\n" +
        "**El estado vigente se lee siempre por `*_head`.** `proposal.payload` es " +
        "entrada efimera y no debe usarse como estado.\n\n" +
        "**Los conceptos se comparten dentro de un espacio de conocimiento.** No pertenecen a un área: " +
        "TCP es el mismo registro lo estudie redes, ciberseguridad o cloud dentro de " +
        "Computer Science. Un dominio agrupa " +
        "RUTAS, y una ruta usa conceptos que no le pertenecen. De que area es un " +
        "concepto se responde por `usedIn` en su ficha, no por una columna.\n\n" +
        "**Lo que puede diferir entre rutas que comparten concepto** es solo el uso: " +
        "rol, orden, `context` y `required` viven en la fila que une ruta y concepto. " +
        "Asociar un concepto a una ruta lo ENLAZA, nunca lo copia.\n\n" +
        "**Alcance**: conceptos y relaciones, con el motor de validacion completo. " +
        "Las rutas de aprendizaje son un MVP editorial simple: secuencias de bloques, " +
        "sin propuestas, versionado ni progreso de usuario.\n\n" +
        "**Una ruta guia, no ensena.** Cada bloque tiene solo titulo, una " +
        "introduccion editorial corta y conceptos primary/support. La explicacion " +
        "tecnica vive exclusivamente en las fichas de concepto, que son compartidas: " +
        "por eso el `context` de un uso es una linea de encuadre y no una segunda " +
        "explicacion del concepto.\n\n" +
        "**Los errores tienen un solo sobre**: `{ error: { code, message, details? } }`, " +
        "con `code` estable (bad_request, unauthorized, forbidden, not_found, conflict, " +
        "validation_blocked, too_many_requests, internal_error). Vale para todos, " +
        "vengan de una regla del " +
        "motor, del enrutador o del parser del cuerpo. Solo el 422 lleva carga util: " +
        "`details.report` con el informe que bloqueo el paso.\n\n" +
        "**Las reglas core** (duplicado, auto-relacion, ciclo ilegal, cardinalidad " +
        "one-to-one y huerfano) se ejecutan al proponer y otra vez al fusionar. Las de " +
        "ciclo y cardinalidad no tienen ninguna red en la base de datos: solo existen " +
        "en el motor. La sexta que hubo, coherencia de dominio, se retiro al hacerse " +
        "globales los conceptos: no queda frontera que cruzar. El catalogo vivo esta " +
        "en GET /validation-rules.\n\n" +
        "**Estados de una version.** `published` significa VIGENTE (la que apunta " +
        "`*_head`), no \"lo estuvo alguna vez\": para eso esta `superseded`. Los estados " +
        "son draft, in_review, published, superseded, deprecated y rejected, con el " +
        "mismo significado para conceptos, relaciones y rutas. La inmutabilidad es de " +
        "CONTENIDO: el estado editorial de una version si evoluciona, y graph_event " +
        "conserva la auditoria.\n\n" +
        "**Deprecar un concepto con aristas vivas se bloquea**, sin cascada automatica: " +
        "la regla concept_deprecate_has_no_relations devuelve la lista de aristas que " +
        "hay que deprecar primero.",
    },
    servers: [{ url: "/api" }],
    tags: [
      { name: "sesion", description: "Entrar, salir y administrar cuentas." },
      { name: "catalogo", description: "Dominios, tipos, clasificaciones y reglas." },
      { name: "conceptos", description: "Lectura del grafo de conceptos." },
      { name: "relaciones", description: "Lectura del grafo de aristas y del mapa." },
      { name: "rutas", description: "Guia editorial de lectura sobre el grafo." },
      { name: "propuestas", description: "Flujo de cambio y revision." },
    ],
    components: {
      securitySchemes: {
        session: {
          type: "apiKey",
          in: "cookie",
          name: "phoenix_session",
          description:
            "Cookie de sesion, puesta por `POST /auth/login` y retirada por " +
            "`POST /auth/logout`. Es httpOnly (ningun script la lee), SameSite=Lax " +
            "(el navegador no la adjunta en peticiones nacidas en otro sitio, que " +
            "es la defensa CSRF de esta API) y dura una semana deslizante.\n\n" +
            "Una cookie caducada o desconocida NO rompe la lectura: se ignora y la " +
            "peticion sigue como anonima. Solo las operaciones que declaran este " +
            "esquema responden 401 sin sesion.",
        },
      },
      schemas: {
        Domain: {
          type: "object",
          required: [
            "id", "code", "name", "description", "publishedRouteCount",
            "draftRouteCount", "conceptCount", "lastUpdatedAt", "knowledgeSpace",
          ],
          properties: {
            id: { type: "string", format: "uuid" },
            code: { type: "string" },
            name: { type: "string" },
            description: { type: "string", maxLength: 500 },
            publishedRouteCount: { type: "integer", minimum: 0 },
            draftRouteCount: { type: "integer", minimum: 0 },
            conceptCount: { type: "integer", minimum: 0 },
            lastUpdatedAt: { type: ["string", "null"], format: "date-time" },
            knowledgeSpace: { type: "object", required: ["code", "name"], properties: { code: { type: "string" }, name: { type: "string" } } },
          },
        },
        KnowledgeSpace: {
          type: "object",
          required: ["id", "code", "name", "description"],
          properties: {
            id: { type: "string", format: "uuid" }, code: { type: "string" },
            name: { type: "string" }, description: { type: "string", maxLength: 500 },
          },
        },
        ValidationReport: validationReport,
        ConceptSummary: conceptSummary,
        RelationSummary: relationSummary,
        LearningPathSummary: learningPathSummary,
        LearningPathDetail: learningPathDetail,
        Proposal: proposal,
        Error: errorResponse,
      },
    },
    paths: {
      "/health": {
        get: {
          tags: ["catalogo"],
          summary: "Comprueba que la API y Postgres responden.",
          description:
            "Consulta Postgres de verdad, asi que un 500 aqui significa que la base " +
            "no responde.",
          responses: responses({ "200": jsonResponse("Sana.", { type: "object" }) }),
        },
      },
      "/auth/login": {
        post: {
          tags: ["sesion"],
          summary: "Entra con usuario o email y contrasena.",
          description:
            "Devuelve el usuario y deja la cookie de sesion. El token NO viaja en el " +
            "cuerpo: hacerlo anularia el httpOnly de la cookie.\n\n" +
            "El 401 es el mismo para una cuenta que no existe, una sin contrasena " +
            "configurada y una contrasena equivocada. Distinguirlos convertiria el " +
            "login en un buscador de cuentas validas.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["identifier", "password"],
                  properties: {
                    identifier: {
                      type: "string",
                      description: "Nombre de usuario o email.",
                      example: "carla",
                    },
                    password: { type: "string", format: "password" },
                  },
                },
              },
            },
          },
          responses: responses({
            "200": jsonResponse("Sesion abierta.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "429": errorResponses["429"],
          }),
        },
      },
      "/auth/logout": {
        post: {
          tags: ["sesion"],
          summary: "Cierra la sesion y borra su fila.",
          description:
            "204 aunque no hubiera sesion: cerrar algo ya cerrado es el resultado " +
            "que se pedia. Al borrarse la fila, la cookie deja de valer al instante " +
            "— que es lo que un JWT no permitiria.",
          responses: responses({ "204": { description: "Sesion cerrada." } }),
        },
      },
      "/auth/me": {
        get: {
          tags: ["sesion"],
          summary: "Quien eres, o null.",
          description:
            "200 siempre. Sin sesion responde `{ user: null }`: no tener cuenta es " +
            "el estado normal de un visitante, no un error.",
          responses: responses({ "200": jsonResponse("Usuario o null.", { type: "object" }) }),
        },
      },
      "/auth/password": {
        post: {
          tags: ["sesion"],
          summary: "Cambia tu propia contrasena.",
          description:
            "La sesion vigente autoriza el cambio, sin pedir la contrasena anterior. " +
            "Al terminar cierra TODAS las sesiones, incluida la que hizo el cambio.",
          security: [{ session: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["newPassword"],
                  properties: {
                    newPassword: { type: "string", format: "password", minLength: 10 },
                  },
                },
              },
            },
          },
          responses: responses({
            "204": { description: "Contrasena cambiada; hay que volver a entrar." },
            "400": errorResponses["400"],
            "401": errorResponses["401"],
          }),
        },
      },
      "/auth/profile": {
        patch: {
          tags: ["sesion"],
          summary: "Edita el perfil de la cuenta con sesion.",
          description:
            "Permite cambiar username, email y bio propios. El rol y el acceso " +
            "quedan fuera de este endpoint y siguen bajo control admin.",
          security: [{ session: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    username: { type: "string", maxLength: 60 },
                    email: { type: "string", maxLength: 200 },
                    bio: { type: "string", maxLength: 1000 },
                  },
                },
              },
            },
          },
          responses: responses({
            "200": jsonResponse("Perfil actualizado.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/admin/system-status": {
        get: {
          tags: ["sesion"],
          summary: "Salud operativa y métricas no sensibles. Solo admin.",
          security: [{ session: [] }],
          responses: responses({
            "200": jsonResponse("Estado del sistema.", { type: "object" }),
            "401": errorResponses["401"],
            "403": errorResponses["403"],
          }),
        },
      },
      "/admin/audit-log": {
        get: {
          tags: ["sesion"],
          summary: "Registro paginado de actividad administrativa. Solo admin.",
          security: [{ session: [] }],
          parameters: [
            { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100, default: 20 } },
            { name: "offset", in: "query", schema: { type: "integer", minimum: 0, default: 0 } },
          ],
          responses: responses({
            "200": jsonResponse("Eventos de auditoría.", { type: "object" }),
            "401": errorResponses["401"],
            "403": errorResponses["403"],
          }),
        },
      },
      "/users": {
        get: {
          tags: ["sesion"],
          summary: "Cuentas existentes, con su rol. Solo admin.",
          description:
            "No es catalogo publico: saber quien tiene acceso y con que rol es " +
            "informacion de la organizacion. Nunca devuelve el hash de la contrasena; " +
            "en su lugar da `canSignIn`.",
          security: [{ session: [] }],
          responses: responses({
            "200": jsonResponse("Lista de cuentas.", { type: "object" }),
            "401": errorResponses["401"],
            "403": errorResponses["403"],
          }),
        },
        post: {
          tags: ["sesion"],
          summary: "Crea una cuenta con su contrasena inicial. Solo admin.",
          description:
            "Aqui no hay registro publico: el flujo de revision supone que detras de " +
            "cada propuesta hay alguien conocido. El rol por defecto es `contributor`, " +
            "el menos poderoso.",
          security: [{ session: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["username", "email", "password"],
                  properties: {
                    username: { type: "string", maxLength: 60 },
                    email: { type: "string", maxLength: 200 },
                    role: {
                      type: "string",
                      enum: ["contributor", "reviewer", "admin"],
                      default: "contributor",
                    },
                    password: { type: "string", format: "password", minLength: 10 },
                  },
                },
              },
            },
          },
          responses: responses({
            "201": jsonResponse("Cuenta creada.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/users/{id}": {
        patch: {
          tags: ["sesion"],
          summary: "Edita permisos, acceso o credenciales de una cuenta. Solo admin.",
          description:
            "Cambiar el rol o la contrasena, o desactivar el acceso, revoca todas " +
            "las sesiones de esa cuenta. Las cuentas marcadas como protegidas solo " +
            "pueden modificarse a si mismas, incluso frente a otros administradores.",
          security: [{ session: [] }],
          parameters: [idParam],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    username: { type: "string", maxLength: 60 },
                    email: { type: "string", maxLength: 200 },
                    role: { type: "string", enum: ["contributor", "reviewer", "admin"] },
                    password: { type: "string", format: "password", minLength: 10 },
                    canSignIn: { type: "boolean" },
                    archived: { type: "boolean" },
                    bio: { type: "string", maxLength: 1000 },
                  },
                },
              },
            },
          },
          responses: responses({
            "200": jsonResponse("Cuenta actualizada.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/knowledge-spaces": {
        get: { tags: ["catalogo"], summary: "Espacios de conocimiento registrados.", responses: responses({ "200": jsonResponse("Lista de espacios.", { type: "object", required: ["items"], properties: { items: { type: "array", items: { $ref: "#/components/schemas/KnowledgeSpace" } } } }) }) },
        post: {
          tags: ["catalogo"], summary: "Crea un espacio de conocimiento vacío. Solo admin.",
          requestBody: { required: true, content: { "application/json": { schema: { type: "object", required: ["code", "name"], properties: { code: { type: "string" }, name: { type: "string" }, description: { type: "string", maxLength: 500 } } } } } },
          responses: responses({ "201": jsonResponse("Espacio creado.", { $ref: "#/components/schemas/KnowledgeSpace" }), "400": errorResponses["400"], "401": errorResponses["401"], "403": errorResponses["403"], "409": errorResponses["409"] }),
        },
      },
      "/domains": {
        get: {
          tags: ["catalogo"],
          summary: "Dominios registrados.",
          parameters: [{ name: "knowledgeSpace", in: "query", schema: { type: "string" }, description: "Filtra las áreas de un espacio de conocimiento." }],
          responses: responses({
            "200": jsonResponse("Lista de áreas con métricas editoriales.", {
              type: "object",
              required: ["items"],
              properties: {
                items: { type: "array", items: { $ref: "#/components/schemas/Domain" } },
              },
            }),
          }),
        },
        post: {
          tags: ["catalogo"],
          summary: "Crea un dominio vacio. Solo admin.",
          description:
            "Un dominio no pasa por el flujo de propuestas: una propuesta se valida " +
            "contra un dominio, asi que el dominio tiene que existir antes. Nace sin " +
            "conceptos y sin clasificaciones propias, pero hereda todos los tipos de " +
            "relacion genericos del motor, que es lo que le permite conectarse con " +
            "los dominios que ya existen. No se borra ni se renombra: el codigo es la " +
            "primera mitad de la URL publica de todos sus conceptos.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["code", "name"],
                  properties: {
                    code: {
                      type: "string",
                      description: 'Slug en minusculas con guiones. Es la URL: "#/sec/...".',
                    },
                    name: { type: "string" },
                    description: { type: "string", maxLength: 500 },
                    knowledgeSpace: { type: "string", description: "Código del espacio contenedor; por defecto computer-science." },
                  },
                },
                examples: {
                  ciberseguridad: {
                    summary: "Un dominio nuevo",
                    value: { code: "sec", name: "Ciberseguridad" },
                  },
                },
              },
            },
          },
          responses: responses({
            "201": jsonResponse("Dominio creado.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/concept-kinds": {
        get: {
          tags: ["catalogo"],
          summary: "Clasificaciones de concepto. Unicas para todo el catalogo.",
          responses: responses({
            "200": jsonResponse("Clasificaciones.", { type: "object" }),
          }),
        },
        post: {
          tags: ["catalogo"],
          summary: "Declara una clasificacion. Solo admin.",
          description:
            "Amplia el vocabulario de TODO el catalogo: desde que los conceptos no " +
            "pertenecen a un dominio, una clasificacion propia de uno no tendria a " +
            "que aplicarse. concept_version sigue exigiendo kind_id para publicar.",
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["code", "label"],
                  properties: {
                    code: {
                      type: "string",
                      description: 'Codigo en minusculas con guion bajo: "vulnerability".',
                    },
                    label: { type: "string" },
                  },
                },
                examples: {
                  vulnerabilidad: {
                    summary: "Una clasificacion de ciberseguridad",
                    value: { code: "vulnerability", label: "Vulnerabilidad" },
                  },
                },
              },
            },
          },
          responses: responses({
            "201": jsonResponse("Clasificacion creada.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/relation-types": {
        get: {
          tags: ["catalogo"],
          summary: "Tipos de relacion y su politica.",
          description:
            "Incluye cardinalidad, simetria, transitividad y si admite ciclos. " +
            "Esa politica no es decorativa: la aplican las reglas de validacion " +
            "al proponer una relacion de ese tipo, y el frontend la usa para " +
            "dibujar cada arista con un trazo distinto.",
          responses: responses({
            "200": jsonResponse("Tipos de relacion.", { type: "object" }),
          }),
        },
      },
      "/validation-rules": {
        get: {
          tags: ["catalogo"],
          summary: "Reglas de validacion activas y a que tipos de propuesta aplican.",
          responses: responses({ "200": jsonResponse("Catalogo de reglas.", { type: "object" }) }),
        },
      },
      "/events": {
        get: {
          tags: ["catalogo"],
          security: [{ session: [] }],
          summary: "Log de eventos del grafo, del mas reciente al mas antiguo.",
          description:
            "Cada fila es un merge: dice que entidad paso de que version a que version " +
            "y por que propuesta. Es la historia reproducible del grafo, con una sola " +
            "secuencia densa (event_seq) para todo el catalogo.",
          parameters: [
            { name: "limit", in: "query", schema: { type: "integer", default: 50 } },
            { name: "offset", in: "query", schema: { type: "integer", default: 1 } },
          ],
          responses: responses({
            "200": jsonResponse("Eventos.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
          }),
        },
      },
      "/concepts": {
        get: {
          tags: ["conceptos"],
          summary: "Catálogo de conceptos publicados de un espacio de conocimiento.",
          parameters: [
            { name: "knowledgeSpace", in: "query", schema: { type: "string" }, description: "Acota el catálogo a un espacio de conocimiento." },
            { name: "q", in: "query", schema: { type: "string" }, description: "Busca en nombre, slug y alias." },
            {
              name: "usedByDomain",
              in: "query",
              schema: { type: "string" },
              description:
                "Lente, no pertenencia: acota a los conceptos que usa alguna ruta de " +
                "ese dominio. El mismo concepto aparece bajo todos los que lo estudian.",
            },
            { name: "kind", in: "query", schema: { type: "string" }, description: "Codigo de clasificacion." },
            {
              name: "status",
              in: "query",
              schema: { type: "string", enum: ["published", "deprecated", "all"], default: "published" },
            },
            { name: "limit", in: "query", schema: { type: "integer", default: 100 } },
            { name: "offset", in: "query", schema: { type: "integer", default: 1 } },
          ],
          responses: responses({
            "200": jsonResponse("Conceptos.", {
              type: "object",
              properties: {
                total: { type: "integer" },
                items: { type: "array", items: conceptSummary },
              },
            }),
            "400": errorResponses["400"],
            "404": errorResponses["404"],
          }),
        },
      },
      "/concepts/{slug}": {
        get: {
          tags: ["conceptos"],
          summary: "Version vigente de un concepto, con sus fuentes y sus usos.",
          description:
            "`usedIn` lista las rutas que lo estudian, con el contexto que cada una le " +
            "da. Es lo que sustituye a la pertenencia a un dominio: de que area es un " +
            "concepto se responde por las rutas que lo usan, que pueden ser varias.",
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
          ],
          responses: responses({
            "200": jsonResponse("Concepto.", conceptSummary),
            "404": errorResponses["404"],
          }),
        },
      },
      "/concepts/{slug}/versions": {
        get: {
          tags: ["conceptos"],
          security: [{ session: [] }],
          summary: "Historia completa del concepto, de la version mas nueva a la mas vieja.",
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
          ],
          responses: responses({
            "200": jsonResponse("Versiones.", { type: "object" }),
            "401": errorResponses["401"],
            "404": errorResponses["404"],
          }),
        },
      },
      "/relations": {
        get: {
          tags: ["relaciones"],
          summary: "Relaciones vigentes del grafo.",
          parameters: [
            { name: "type", in: "query", schema: { type: "string" }, description: "Codigo del tipo de relacion." },
            { name: "concept", in: "query", schema: { type: "string" }, description: "Slug de un concepto: aristas donde participa, en cualquier direccion." },
            {
              name: "status",
              in: "query",
              schema: { type: "string", enum: ["published", "deprecated", "all"], default: "published" },
            },
            { name: "limit", in: "query", schema: { type: "integer", default: 200 } },
            { name: "offset", in: "query", schema: { type: "integer", default: 1 } },
          ],
          responses: responses({
            "200": jsonResponse("Relaciones.", {
              type: "object",
              properties: {
                total: { type: "integer" },
                items: { type: "array", items: relationSummary },
              },
            }),
            "400": errorResponses["400"],
          }),
        },
      },
      "/graph": {
        get: {
          tags: ["relaciones"],
          summary: "El grafo publicado completo: nodos y aristas en una respuesta.",
          description:
            "Pensado para la vista mapa, que necesita todo de golpe en vez de una " +
            "peticion por concepto. Cada nodo trae su grado (aristas incidentes) para " +
            "poder dimensionarlo.",
          parameters: [{ name: "knowledgeSpace", in: "query", schema: { type: "string" }, description: "Acota el grafo a un espacio de conocimiento." }],
          responses: responses({
            "200": jsonResponse("Grafo.", {
              type: "object",
              properties: {
                nodes: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string", format: "uuid" },
                      slug: {
                        type: "string",
                        description:
                          "Identidad del nodo, y unica en todo el grafo. Antes habia que " +
                          'componer "dominio/slug" porque dos dominios podian tener cada ' +
                          'uno su "tcp"; con unicidad global el slug basta.',
                      },
                      name: { type: "string" },
                      kind: { type: "string", nullable: true },
                      status: { type: "string" },
                      degree: { type: "integer", description: "Aristas publicadas incidentes." },
                    },
                  },
                },
                edges: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      id: { type: "string", format: "uuid" },
                      source: { type: "string", description: "slug del origen" },
                      target: { type: "string", description: "slug del destino" },
                      type: { type: "string" },
                      label: { type: "string" },
                    },
                  },
                },
              },
            }),
          }),
        },
      },
      "/domains/{code}/routes": {
        get: {
          tags: ["rutas"],
          summary: "Rutas publicadas del dominio.",
          description:
            "Lista solo rutas publicadas. Una ruta guia el orden de lectura de un tema " +
            "en bloques editoriales cortos. Sin progreso de " +
            "usuario ni recomendaciones.",
          parameters: [domainParam],
          responses: responses({
            "200": jsonResponse("Rutas publicadas.", {
              type: "object",
              properties: { items: { type: "array", items: learningPathSummary } },
            }),
            "404": errorResponses["404"],
          }),
        },
      },
      "/routes/{slug}": {
        get: {
          tags: ["rutas"],
          summary: "Detalle de una ruta con sus bloques ordenados.",
          parameters: [
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
          ],
          responses: responses({
            "200": jsonResponse("Ruta.", learningPathDetail),
            "404": errorResponses["404"],
          }),
        },
      },
      "/routes": {
        post: {
          tags: ["rutas"],
          summary: "Escritura directa retirada.",
          deprecated: true,
          description: "Devuelve 409. Crea una propuesta create_path con la ruta completa.",
          security: [{ session: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["domain", "title", "slug", "description"],
                  properties: {
                    domain: { type: "string" },
                    title: { type: "string" },
                    slug: { type: "string" },
                    description: { type: "string" },
                    status: { type: "string", enum: ["draft", "published"], default: "draft" },
                  },
                },
              },
            },
          },
          responses: responses({
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/routes/{id}": {
        patch: {
          tags: ["rutas"],
          summary: "Escritura directa retirada.",
          deprecated: true,
          description: "Devuelve 409. Crea una propuesta edit_path con la ruta completa.",
          security: [{ session: [] }],
          parameters: [idParam],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  properties: {
                    title: { type: "string" },
                    description: { type: "string" },
                    status: { type: "string", enum: ["draft", "published"] },
                  },
                },
              },
            },
          },
          responses: responses({
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/routes/{id}/blocks": {
        put: {
          tags: ["rutas"],
          summary: "Escritura directa retirada.",
          deprecated: true,
          description: "Devuelve 409. Los bloques forman parte del payload de edit_path.",
          security: [{ session: [] }],
          parameters: [idParam],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["blocks"],
                  properties: {
                    blocks: {
                      type: "array",
                      minItems: 1,
                      items: {
                        type: "object",
                        required: ["title", "concepts"],
                        properties: {
                          position: { type: "integer", minimum: 1 },
                          title: { type: "string" },
                          intro: { type: "string", maxLength: 900 },
                          concepts: {
                            type: "array",
                            minItems: 1,
                            items: {
                              type: "object",
                              required: ["conceptId", "role"],
                              properties: {
                                conceptId: { type: "string", format: "uuid" },
                                role: { type: "string", enum: ["primary", "support"] },
                              },
                            },
                          },
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          responses: responses({
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/relations/{id}": {
        get: {
          tags: ["relaciones"],
          summary: "Version vigente de una relacion, con sus fuentes.",
          parameters: [idParam],
          responses: responses({
            "200": jsonResponse("Relacion.", relationSummary),
            "400": errorResponses["400"],
            "404": errorResponses["404"],
          }),
        },
      },
      "/relations/{id}/versions": {
        get: {
          tags: ["relaciones"],
          security: [{ session: [] }],
          summary: "Historia completa de la relacion.",
          parameters: [idParam],
          responses: responses({
            "200": jsonResponse("Versiones.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "404": errorResponses["404"],
          }),
        },
      },
      "/proposals": {
        get: {
          tags: ["propuestas"],
          security: [{ session: [] }],
          summary: "Lista propuestas con filtros.",
          parameters: [
            { name: "status", in: "query", schema: { type: "string" } },
            { name: "kind", in: "query", schema: { type: "string" } },
            { name: "author", in: "query", schema: { type: "string" }, description: "username" },
            { name: "limit", in: "query", schema: { type: "integer", default: 50 } },
            { name: "offset", in: "query", schema: { type: "integer", default: 1 } },
          ],
          responses: responses({
            "200": jsonResponse("Propuestas.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
          }),
        },
        post: {
          tags: ["propuestas"],
          summary: "Abre una propuesta y la valida al instante.",
          description:
            "La respuesta ya incluye `validationReport`. Con `errorCount > 0` la " +
            "propuesta no puede aprobarse hasta que el autor corrija el payload.",
          security: [{ session: [] }],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["kind", "payload"],
                  properties: {
                    kind: {
                      type: "string",
                      enum: [
        "create_concept",
        "edit_concept",
        "deprecate_concept",
        "create_relation",
        "edit_relation",
        "deprecate_relation",
        "create_path",
        "edit_path",
      ],
                    },
                    domain: {
                      type: "string",
                      description: "Obligatorio en edit/deprecate. En create va dentro del payload.",
                    },
                    targetSlug: {
                      type: "string",
                      description: "Obligatorio en edit/deprecate de concepto.",
                    },
                    targetRelationId: {
                      type: "string",
                      format: "uuid",
                      description: "Identifica la relacion en edit/deprecate de relacion.",
                    },
                    target: {
                      type: "object",
                      description:
                        "Alternativa a targetRelationId: el trio que nombra la relacion en " +
                        "lenguaje humano. Una relacion no tiene slug, asi que suele ser mas " +
                        "comodo que copiar un UUID. Requiere tambien el campo domain.",
                      properties: {
                        sourceSlug: { type: "string" },
                        relationType: { type: "string" },
                        targetSlug: { type: "string" },
                      },
                    },
                    payload: { type: "object" },
                  },
                },
                examples: {
                  crear: {
                    summary: "Crear un concepto nuevo",
                    value: {
                      kind: "create_concept",
                      payload: {
                        knowledgeSpace: "computer-science",
                        slug: "quic",
                        name: "QUIC",
                        kind: "protocol",
                        aliases: ["Quick UDP Internet Connections"],
                        summary: "Protocolo de transporte cifrado sobre UDP que multiplexa flujos sin bloqueo de cabeza de linea.",
                        body: "QUIC mueve a espacio de usuario...",
                        evidence: [
                          {
                            source: {
                              title: "RFC 9000: QUIC: A UDP-Based Multiplexed and Secure Transport",
                              url: "https://www.rfc-editor.org/rfc/rfc9000",
                              sourceType: "rfc",
                            },
                          },
                        ],
                      },
                    },
                  },
                  editar: {
                    summary: "Editar un concepto existente",
                    value: {
                      kind: "edit_concept",
                      targetSlug: "tcp",
                      payload: { summary: "Resumen corregido del protocolo." },
                    },
                  },
                  crearRelacion: {
                    summary: "Crear una relacion",
                    value: {
                      kind: "create_relation",
                      payload: {
                        sourceSlug: "quic",
                        relationType: "requires",
                        targetSlug: "udp",
                        evidence: [
                          {
                            source: {
                              title: "RFC 9000: QUIC",
                              url: "https://www.rfc-editor.org/rfc/rfc9000",
                              sourceType: "rfc",
                            },
                          },
                        ],
                      },
                    },
                  },
                  crearRelacionEntreAreas: {
                    summary: "Conectar dos conceptos que estudian areas distintas",
                    description:
                      "No hay nada especial que declarar: los conceptos son globales, asi " +
                      "que una arista entre un concepto que solo estudian las rutas de " +
                      "ciberseguridad y otro que estudian las de informatica se escribe " +
                      "igual que cualquier otra. Antes de la 0014 esto exigia sourceDomain, " +
                      "targetDomain y un tipo generico; los tres campos ya no existen.",
                    value: {
                      kind: "create_relation",
                      payload: {
                        sourceSlug: "ataque-mitm",
                        relationType: "requires",
                        targetSlug: "tcp",
                      },
                    },
                  },
                  reclasificarRelacion: {
                    summary: "Reclasificar una relacion, senalandola por su trio",
                    description:
                      "Los extremos NO se pueden cambiar: son el sujeto de la afirmacion. " +
                      "Si la relacion correcta es otra, depreca esta y crea la nueva.",
                    value: {
                      kind: "edit_relation",
                      target: { sourceSlug: "quic", relationType: "requires", targetSlug: "udp" },
                      payload: { relationType: "uses" },
                    },
                  },
                  deprecarRelacion: {
                    summary: "Deprecar una relacion",
                    value: {
                      kind: "deprecate_relation",
                      target: { sourceSlug: "quic", relationType: "uses", targetSlug: "udp" },
                      payload: { reason: "Se afirmo por error; la dependencia real es otra." },
                    },
                  },
                  deprecar: {
                    summary: "Deprecar un concepto",
                    value: {
                      kind: "deprecate_concept",
                      targetSlug: "sha-1",
                      payload: { reason: "Roto frente a colisiones desde 2017; sustituido por SHA-256." },
                    },
                  },
                },
              },
            },
          },
          // Sin 422: una propuesta con errores de validacion se crea igual y
          // responde 201 con el informe dentro. Lo que bloquea el informe es
          // aprobar y fusionar, no abrir.
          responses: responses({
            "201": jsonResponse("Propuesta creada y validada.", proposal),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "404": errorResponses["404"],
          }),
        },
      },
      "/proposals/{id}": {
        get: {
          tags: ["propuestas"],
          summary: "Detalle de una propuesta, con revisiones e informe.",
          description:
            "Privada: la propuesta, su informe y sus revisiones exigen sesión. " +
            "canReview / canMerge / canEditPayload los resuelve el servidor para el " +
            "usuario de la sesión, para que el cliente no " +
            "tenga que replicar las reglas.",
          security: [{ session: [] }],
          parameters: [idParam],
          responses: responses({
            "200": jsonResponse("Propuesta.", proposal),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "404": errorResponses["404"],
          }),
        },
        patch: {
          tags: ["propuestas"],
          summary: "El autor corrige el payload; la propuesta vuelve a open y se revalida.",
          security: [{ session: [] }],
          parameters: [idParam],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["payload"],
                  properties: { payload: { type: "object" } },
                },
              },
            },
          },
          responses: responses({
            "200": jsonResponse("Propuesta actualizada.", proposal),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/proposals/{id}/validate": {
        post: {
          tags: ["propuestas"],
          summary: "Vuelve a ejecutar las reglas contra el estado actual del grafo.",
          description:
            "Un informe se queda rancio en cuanto otra propuesta se fusiona. El merge " +
            "revalida solo, asi que esto es sobre todo para que el revisor mire datos " +
            "frescos.\n\n" +
            "Exige sesion aunque no cambie el grafo: reescribe el informe guardado. " +
            "Leerlo tal cual esta si es publico, en `GET /proposals/{id}`.",
          security: [{ session: [] }],
          parameters: [idParam],
          responses: responses({
            "200": jsonResponse("Informe nuevo.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "404": errorResponses["404"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/proposals/{id}/rebase": {
        post: {
          tags: ["propuestas"],
          summary: "Actualiza explicitamente la version base al head actual.",
          description: "Conserva el payload, vuelve a open y revalida. Solo el autor o un admin.",
          security: [{ session: [] }], parameters: [idParam],
          responses: responses({
            "200": jsonResponse("Propuesta rebasada.", proposal),
            "401": errorResponses["401"], "403": errorResponses["403"],
            "404": errorResponses["404"], "409": errorResponses["409"],
          }),
        },
      },
      "/domains/{code}": {
        patch: {
          tags: ["catalogo"],
          summary: "Actualiza la descripción pública de un área. Solo admin.",
          parameters: [domainParam],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["description"],
                  properties: { description: { type: "string", maxLength: 500 } },
                },
              },
            },
          },
          responses: responses({
            "200": jsonResponse("Área actualizada.", { type: "object" }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
          }),
        },
      },
      "/proposals/{id}/reviews": {
        post: {
          tags: ["propuestas"],
          summary: "Registra una decision de revision.",
          description:
            "Exige rol reviewer o admin, y que no seas el autor. Aprobar exige un " +
            "informe sin errores; rechazar no, porque no tiene sentido obligar a " +
            "arreglar algo que se descarta. Un revisor que ya opino actualiza su decision.",
          security: [{ session: [] }],
          parameters: [idParam],
          requestBody: {
            required: true,
            content: {
              "application/json": {
                schema: {
                  type: "object",
                  required: ["decision"],
                  properties: {
                    decision: {
                      type: "string",
                      enum: ["approve", "request_changes", "reject"],
                    },
                    comment: { type: "string" },
                  },
                },
              },
            },
          },
          responses: responses({
            "201": jsonResponse("Revision registrada.", proposal),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
            "409": errorResponses["409"],
          }),
        },
      },
      "/proposals/{id}/merge": {
        post: {
          tags: ["propuestas"],
          summary: "Fusiona una propuesta aprobada: crea la version, mueve el head y anota el evento.",
          description:
            "Revalida dentro de la transaccion: si el grafo cambio desde la aprobacion " +
            "responde 422 con el informe. Nunca modifica una version existente.",
          security: [{ session: [] }],
          parameters: [idParam],
          responses: responses({
            "200": jsonResponse("Fusionada.", {
              type: "object",
              properties: {
                proposal,
                merged: {
                  type: "object",
                  properties: {
                    conceptId: { type: "string", format: "uuid" },
                    slug: { type: "string" },
                    fromVersionId: { type: "string", format: "uuid", nullable: true },
                    toVersionId: { type: "string", format: "uuid" },
                    versionNum: { type: "integer" },
                    status: { type: "string" },
                    eventSeq: { type: "integer" },
                  },
                },
              },
            }),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "404": errorResponses["404"],
            "409": errorResponses["409"],
            "422": errorResponses["422"],
          }),
        },
      },
    },
    "x-validation-rules": describeRules(),
  };
}
