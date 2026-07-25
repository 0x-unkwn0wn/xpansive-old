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
  "401": jsonResponse("Falta o no vale la cabecera X-User-Id.", errorResponse),
  "403": jsonResponse("El rol del usuario no permite la accion.", errorResponse),
  "404": jsonResponse("El recurso no existe.", errorResponse),
  "409": jsonResponse("Choca con el estado actual del grafo.", errorResponse),
  "422": jsonResponse(
    "La validacion automatica bloquea el avance. Lleva el informe en details.report.",
    errorResponse,
  ),
} as const;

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

const proposal = {
  type: "object",
  properties: {
    id: { type: "string", format: "uuid" },
    kind: {
      type: "string",
      enum: ["create_concept", "edit_concept", "deprecate_concept"],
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
    validationReport: { ...validationReport, nullable: true },
    reviews: { type: "array", items: { type: "object" } },
    canReview: { type: "boolean" },
    canMerge: { type: "boolean" },
    canEditPayload: { type: "boolean" },
    createdAt: { type: "string", format: "date-time" },
  },
} as const;

const domainParam = {
  name: "code",
  in: "path",
  required: true,
  schema: { type: "string" },
  description: 'Codigo del dominio, p. ej. "cs".',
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
      title: "Phoenix-Knowledge API",
      version: "0.2.0",
      description:
        "Motor de conocimiento: conceptos con identidad estable, versionado " +
        "inmutable y flujo propuesta -> validacion -> revision -> merge.\n\n" +
        "**Autenticacion simulada.** No hay login en el MVP: manda la cabecera " +
        "`X-User-Id` con el id de un usuario de `GET /api/users`. El backend se " +
        "lo cree, asi que esta API no debe exponerse fuera de local.\n\n" +
        "**El estado vigente se lee siempre por `*_head`.** `proposal.payload` es " +
        "entrada efimera y no debe usarse como estado.\n\n" +
        "Fase 2: solo conceptos. Las relaciones llegan en la fase 3.",
    },
    servers: [{ url: "/api" }],
    tags: [
      { name: "catalogo", description: "Dominios, usuarios, tipos y reglas." },
      { name: "conceptos", description: "Lectura del grafo publicado." },
      { name: "propuestas", description: "Flujo de cambio y revision." },
    ],
    components: {
      securitySchemes: {
        simulatedUser: {
          type: "apiKey",
          in: "header",
          name: "X-User-Id",
          description: "UUID de un usuario existente. Sin criptografia: solo para el MVP.",
        },
      },
      schemas: { ValidationReport: validationReport, ConceptSummary: conceptSummary, Proposal: proposal, Error: errorResponse },
    },
    paths: {
      "/health": {
        get: {
          tags: ["catalogo"],
          summary: "Comprueba que la API y Postgres responden.",
          responses: { "200": jsonResponse("Sana.", { type: "object" }) },
        },
      },
      "/users": {
        get: {
          tags: ["catalogo"],
          summary: "Usuarios disponibles para el selector de \"actuar como\".",
          responses: { "200": jsonResponse("Lista de usuarios.", { type: "object" }) },
        },
      },
      "/domains": {
        get: {
          tags: ["catalogo"],
          summary: "Dominios registrados.",
          responses: { "200": jsonResponse("Lista de dominios.", { type: "object" }) },
        },
      },
      "/domains/{code}/concept-kinds": {
        get: {
          tags: ["catalogo"],
          summary: "Clasificaciones del dominio, mas las genericas del motor.",
          parameters: [domainParam],
          responses: {
            "200": jsonResponse("Clasificaciones.", { type: "object" }),
            "404": errorResponses["404"],
          },
        },
      },
      "/domains/{code}/relation-types": {
        get: {
          tags: ["catalogo"],
          summary: "Tipos de relacion visibles en el dominio y su politica.",
          description:
            "Incluye cardinalidad, simetria, transitividad y si admite ciclos. " +
            "Las relaciones no se pueden proponer todavia (fase 3).",
          parameters: [domainParam],
          responses: {
            "200": jsonResponse("Tipos de relacion.", { type: "object" }),
            "404": errorResponses["404"],
          },
        },
      },
      "/validation-rules": {
        get: {
          tags: ["catalogo"],
          summary: "Reglas de validacion activas y a que tipos de propuesta aplican.",
          responses: { "200": jsonResponse("Catalogo de reglas.", { type: "object" }) },
        },
      },
      "/domains/{code}/events": {
        get: {
          tags: ["catalogo"],
          summary: "Log de eventos del grafo, del mas reciente al mas antiguo.",
          description:
            "Cada fila es un merge: dice que entidad paso de que version a que version " +
            "y por que propuesta. Es la historia reproducible del dominio.",
          parameters: [
            domainParam,
            { name: "limit", in: "query", schema: { type: "integer", default: 50 } },
            { name: "offset", in: "query", schema: { type: "integer", default: 1 } },
          ],
          responses: {
            "200": jsonResponse("Eventos.", { type: "object" }),
            "404": errorResponses["404"],
          },
        },
      },
      "/domains/{code}/concepts": {
        get: {
          tags: ["conceptos"],
          summary: "Conceptos publicados del dominio.",
          parameters: [
            domainParam,
            { name: "q", in: "query", schema: { type: "string" }, description: "Busca en nombre, slug y alias." },
            { name: "kind", in: "query", schema: { type: "string" }, description: "Codigo de clasificacion." },
            {
              name: "status",
              in: "query",
              schema: { type: "string", enum: ["published", "deprecated", "all"], default: "published" },
            },
            { name: "limit", in: "query", schema: { type: "integer", default: 100 } },
            { name: "offset", in: "query", schema: { type: "integer", default: 1 } },
          ],
          responses: {
            "200": jsonResponse("Conceptos.", {
              type: "object",
              properties: {
                total: { type: "integer" },
                items: { type: "array", items: conceptSummary },
              },
            }),
            "404": errorResponses["404"],
          },
        },
      },
      "/domains/{code}/concepts/{slug}": {
        get: {
          tags: ["conceptos"],
          summary: "Version vigente de un concepto, con sus fuentes.",
          parameters: [
            domainParam,
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
          ],
          responses: {
            "200": jsonResponse("Concepto.", conceptSummary),
            "404": errorResponses["404"],
          },
        },
      },
      "/domains/{code}/concepts/{slug}/versions": {
        get: {
          tags: ["conceptos"],
          summary: "Historia completa del concepto, de la version mas nueva a la mas vieja.",
          parameters: [
            domainParam,
            { name: "slug", in: "path", required: true, schema: { type: "string" } },
          ],
          responses: {
            "200": jsonResponse("Versiones.", { type: "object" }),
            "404": errorResponses["404"],
          },
        },
      },
      "/proposals": {
        get: {
          tags: ["propuestas"],
          summary: "Lista propuestas con filtros.",
          parameters: [
            { name: "status", in: "query", schema: { type: "string" } },
            { name: "kind", in: "query", schema: { type: "string" } },
            { name: "author", in: "query", schema: { type: "string" }, description: "username" },
            { name: "limit", in: "query", schema: { type: "integer", default: 50 } },
            { name: "offset", in: "query", schema: { type: "integer", default: 1 } },
          ],
          responses: {
            "200": jsonResponse("Propuestas.", { type: "object" }),
            "400": errorResponses["400"],
          },
        },
        post: {
          tags: ["propuestas"],
          summary: "Abre una propuesta y la valida al instante.",
          description:
            "La respuesta ya incluye `validationReport`. Con `errorCount > 0` la " +
            "propuesta no puede aprobarse hasta que el autor corrija el payload.",
          security: [{ simulatedUser: [] }],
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
                      enum: ["create_concept", "edit_concept", "deprecate_concept"],
                    },
                    domain: {
                      type: "string",
                      description: "Obligatorio en edit/deprecate. En create va dentro del payload.",
                    },
                    targetSlug: {
                      type: "string",
                      description: "Obligatorio en edit/deprecate: sobre que concepto actua.",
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
                        domain: "cs",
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
                      domain: "cs",
                      targetSlug: "tcp",
                      payload: { summary: "Resumen corregido del protocolo." },
                    },
                  },
                  deprecar: {
                    summary: "Deprecar un concepto",
                    value: {
                      kind: "deprecate_concept",
                      domain: "cs",
                      targetSlug: "sha-1",
                      payload: { reason: "Roto frente a colisiones desde 2017; sustituido por SHA-256." },
                    },
                  },
                },
              },
            },
          },
          responses: {
            "201": jsonResponse("Propuesta creada y validada.", proposal),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "404": errorResponses["404"],
          },
        },
      },
      "/proposals/{id}": {
        get: {
          tags: ["propuestas"],
          summary: "Detalle de una propuesta, con revisiones e informe.",
          description:
            "canReview / canMerge / canEditPayload los resuelve el servidor para el " +
            "usuario de la cabecera, para que el cliente no tenga que replicar las reglas.",
          parameters: [idParam],
          responses: {
            "200": jsonResponse("Propuesta.", proposal),
            "404": errorResponses["404"],
          },
        },
        patch: {
          tags: ["propuestas"],
          summary: "El autor corrige el payload; la propuesta vuelve a open y se revalida.",
          security: [{ simulatedUser: [] }],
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
          responses: {
            "200": jsonResponse("Propuesta actualizada.", proposal),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "409": errorResponses["409"],
          },
        },
      },
      "/proposals/{id}/validate": {
        post: {
          tags: ["propuestas"],
          summary: "Vuelve a ejecutar las reglas contra el estado actual del grafo.",
          description:
            "Un informe se queda rancio en cuanto otra propuesta se fusiona. El merge " +
            "revalida solo, asi que esto es sobre todo para que el revisor mire datos frescos.",
          parameters: [idParam],
          responses: {
            "200": jsonResponse("Informe nuevo.", { type: "object" }),
            "404": errorResponses["404"],
            "409": errorResponses["409"],
          },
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
          security: [{ simulatedUser: [] }],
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
          responses: {
            "201": jsonResponse("Revision registrada.", proposal),
            "400": errorResponses["400"],
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "409": errorResponses["409"],
          },
        },
      },
      "/proposals/{id}/merge": {
        post: {
          tags: ["propuestas"],
          summary: "Fusiona una propuesta aprobada: crea la version, mueve el head y anota el evento.",
          description:
            "Revalida dentro de la transaccion: si el grafo cambio desde la aprobacion " +
            "responde 422 con el informe. Nunca modifica una version existente.",
          security: [{ simulatedUser: [] }],
          parameters: [idParam],
          responses: {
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
            "401": errorResponses["401"],
            "403": errorResponses["403"],
            "409": errorResponses["409"],
            "422": errorResponses["422"],
          },
        },
      },
    },
    "x-validation-rules": describeRules(),
  };
}
