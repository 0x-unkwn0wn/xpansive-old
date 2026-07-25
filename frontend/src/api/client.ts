/**
 * Cliente de la API.
 *
 * Manda `X-User-Id` cuando hay un usuario seleccionado. Leer es publico, asi que
 * la cabecera no es obligatoria; lo que cambia al mandarla es que las respuestas
 * traigan resueltos los permisos de ese usuario (canReview, canMerge...).
 */
import type {
  ConceptDetail,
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

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

/** Id del usuario "actuando como". Lo fija el selector de la cabecera. */
let actingUserId: string | null = null;

export function setActingUser(userId: string | null): void {
  actingUserId = userId;
}

async function get<T>(path: string): Promise<T> {
  const headers: Record<string, string> = {};
  if (actingUserId !== null) headers["X-User-Id"] = actingUserId;

  const response = await fetch(`/api${path}`, { headers });

  if (!response.ok) {
    // El backend responde siempre { error: { code, message } }. Si no lo hace,
    // es que algo mas se rompio y conviene decirlo tal cual.
    let code = "error";
    let message = `La peticion a ${path} fallo con ${response.status}.`;
    try {
      const body = (await response.json()) as { error?: { code: string; message: string } };
      if (body.error) {
        code = body.error.code;
        message = body.error.message;
      }
    } catch {
      /* respuesta no-JSON: se queda el mensaje generico */
    }
    throw new ApiError(response.status, code, message);
  }

  return (await response.json()) as T;
}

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
};
