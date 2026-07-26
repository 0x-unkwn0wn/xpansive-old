/**
 * Cliente de la API.
 *
 * Manda `X-User-Id` cuando hay un usuario seleccionado. Leer es publico, asi que
 * la cabecera no es obligatoria; lo que cambia al mandarla es que las respuestas
 * traigan resueltos los permisos de ese usuario (canReview, canMerge...).
 */
import type {
  ConceptDetail,
  MergeOutcome,
  Proposal,
  ProposalKind,
  RelationSummary,
  ReviewDecision,
  ValidationReport,
  ConceptKind,
  ConceptSummary,
  ConceptVersionEntry,
  Domain,
  DomainGraph,
  GraphEventEntry,
  Paged,
  RelationType,
  User,
} from "./types.js";

/**
 * Status de un fallo que no llego a ser una respuesta HTTP: la API no responde,
 * o el error nacio en el cliente. No hay codigo de estado que contarle al
 * usuario, pero el resto del sobre vale igual.
 */
export const NO_RESPONSE = 0;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  /** En un 422 lleva `report` con el informe de validacion que bloqueo el paso. */
  readonly details: Record<string, unknown> | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }

  /** Informe que acompana a un 422, si lo hay. */
  get report(): ValidationReport | null {
    const report = this.details?.["report"];
    return (report as ValidationReport | undefined) ?? null;
  }
}

/**
 * Convierte cualquier fallo en un ApiError.
 *
 * Las vistas necesitan el objeto entero (el 422 trae el informe), asi que
 * envolver lo desconocido en vez de reducirlo a texto deja un solo tipo de
 * estado de error y un solo render. Lo que no es un ApiError es un fallo del
 * propio cliente, y no tiene un status que ensenar.
 */
export function asApiError(cause: unknown): ApiError {
  if (cause instanceof ApiError) return cause;
  return new ApiError(
    NO_RESPONSE,
    "client_error",
    cause instanceof Error && cause.message !== ""
      ? cause.message
      : "Algo fallo en la interfaz al procesar la respuesta.",
  );
}

/**
 * Texto que se le ensena al usuario por un fallo cualquiera.
 *
 * Existe para que las vistas no repitan cada una su propio mensaje de respaldo:
 * seis textos distintos para la misma causa no informan de seis cosas, informan
 * de por donde paso el error.
 */
export function describeError(cause: unknown): string {
  return asApiError(cause).message;
}

/** Id del usuario "actuando como". Lo fija el selector de la cabecera. */
let actingUserId: string | null = null;

export function setActingUser(userId: string | null): void {
  actingUserId = userId;
}

async function request<T>(
  method: "GET" | "POST" | "PATCH",
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {};
  if (actingUserId !== null) headers["X-User-Id"] = actingUserId;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  // Si la API no esta levantada, fetch rechaza antes de haber una respuesta. Sin
  // esto sale un TypeError crudo y cada vista lo cuenta a su manera; el unico
  // sitio que sabe de verdad que ha pasado es este.
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(
      NO_RESPONSE,
      "network_unreachable",
      'La API no responde en http://localhost:3001. Arrancala con "npm run dev" desde la raiz.',
    );
  }

  if (!response.ok) {
    // El backend responde siempre { error: { code, message } }. Si no lo hace,
    // es que algo mas se rompio y conviene decirlo tal cual.
    let code = "error";
    let message = `La peticion a ${path} fallo con ${response.status}.`;
    let details: Record<string, unknown> | undefined;
    try {
      const payload = (await response.json()) as {
        error?: { code: string; message: string; details?: Record<string, unknown> };
      };
      if (payload.error) {
        code = payload.error.code;
        message = payload.error.message;
        details = payload.error.details;
      }
    } catch {
      /* respuesta no-JSON: se queda el mensaje generico */
    }
    throw new ApiError(response.status, code, message, details);
  }

  return (await response.json()) as T;
}

const get = <T,>(path: string): Promise<T> => request<T>("GET", path);

export const api = {
  users: () => get<{ items: User[] }>("/users").then((r) => r.items),

  domains: () => get<{ items: Domain[] }>("/domains").then((r) => r.items),

  conceptKinds: (domain: string) =>
    get<{ items: ConceptKind[] }>(`/domains/${domain}/concept-kinds`).then((r) => r.items),

  relationTypes: (domain: string) =>
    get<{ items: RelationType[] }>(`/domains/${domain}/relation-types`).then((r) => r.items),

  concepts: (domain: string, options: { q?: string; kind?: string; status?: string } = {}) => {
    const params = new URLSearchParams({ limit: "500" });
    if (options.q) params.set("q", options.q);
    if (options.kind) params.set("kind", options.kind);
    if (options.status) params.set("status", options.status);
    return get<Paged<ConceptSummary> & { domain: Domain }>(
      `/domains/${domain}/concepts?${params}`,
    );
  },

  concept: (domain: string, slug: string) =>
    get<ConceptDetail>(`/domains/${domain}/concepts/${slug}`),

  conceptVersions: (domain: string, slug: string) =>
    get<{ items: ConceptVersionEntry[] }>(`/domains/${domain}/concepts/${slug}/versions`).then(
      (r) => r.items,
    ),

  graph: (domain: string) => get<DomainGraph>(`/domains/${domain}/graph`),

  events: (domain: string, limit = 25) =>
    get<Paged<GraphEventEntry>>(`/domains/${domain}/events?limit=${limit}`),

  relations: (
    domain: string,
    options: { concept?: string; status?: string } = {},
  ) => {
    const params = new URLSearchParams({ limit: "500" });
    if (options.concept) params.set("concept", options.concept);
    // Sin `status` la API devuelve solo las vigentes. "deprecated" es lo que
    // hace falta para poder contar lo que dejo de ser cierto.
    if (options.status) params.set("status", options.status);
    return get<Paged<RelationSummary>>(`/domains/${domain}/relations?${params}`);
  },

  // ---------- propuestas ----------

  proposals: (options: { status?: string; kind?: string } = {}) => {
    const params = new URLSearchParams({ limit: "100" });
    if (options.status) params.set("status", options.status);
    if (options.kind) params.set("kind", options.kind);
    return get<Paged<Proposal>>(`/proposals?${params}`);
  },

  proposal: (id: string) => get<Proposal>(`/proposals/${id}`),

  createProposal: (body: {
    kind: ProposalKind;
    payload: unknown;
    domain?: string;
    targetSlug?: string;
    targetRelationId?: string;
    target?: { sourceSlug: string; relationType: string; targetSlug: string };
  }) => request<Proposal>("POST", "/proposals", body),

  updateProposal: (id: string, payload: unknown) =>
    request<Proposal>("PATCH", `/proposals/${id}`, { payload }),

  revalidate: (id: string) =>
    request<{ report: ValidationReport; proposal: Proposal }>(
      "POST",
      `/proposals/${id}/validate`,
    ),

  review: (id: string, decision: ReviewDecision, comment?: string) =>
    request<Proposal>("POST", `/proposals/${id}/reviews`, {
      decision,
      ...(comment !== undefined && comment !== "" ? { comment } : {}),
    }),

  merge: (id: string) =>
    request<{ proposal: Proposal; merged: MergeOutcome }>(
      "POST",
      `/proposals/${id}/merge`,
    ),
};
