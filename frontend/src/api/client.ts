/**
 * Cliente de la API.
 *
 * La identidad no la pone este fichero: viaja en una cookie httpOnly que el
 * navegador adjunta solo. Por eso no hay ningun token guardado aqui ni en
 * `localStorage` — el JavaScript de la pagina no puede leer esa cookie, que es
 * justamente lo que se quiere.
 *
 * Leer sigue siendo publico: sin sesion, todo lo de lectura responde igual. Lo
 * que cambia al haber sesion es que el servidor resuelve los permisos de esa
 * persona (canReview, canMerge...) y deja escribir.
 */
import type {
  ConceptDetail,
  ConceptInsight,
  DerivedPaths,
  GraphPerspective,
  RouteInsight,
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
  KnowledgeSpace,
  SystemStatus,
  AdminAuditEntry,
  Graph,
  GraphEventEntry,
  LearningPathDetail,
  LearningPathConceptRole,
  LearningPathStatus,
  LearningPathSummary,
  Paged,
  RelationType,
  User,
  UserAccount,
  UserRole,
  SearchResult,
  AdaptivePath,
  ResolvedConcept,
  TrackedLearningRoute,
} from "./types.js";
import { requestedLocale } from "../i18n.js";

/**
 * Status de un fallo que no llego a ser una respuesta HTTP: la API no responde,
 * o el error nacio en el cliente. No hay codigo de estado que contarle al
 * usuario, pero el resto del sobre vale igual.
 */
export const NO_RESPONSE = 0;

/** Aviso interno: una accion autenticada descubrio que la sesion ya no existe. */
export const SESSION_EXPIRED_EVENT = "phoenix:session-expired";

/**
 * Vacía conserva el proxy `/api` de Vite/Nginx. Cloudflare Pages puede fijarla
 * durante el build a `https://api.xpansive.org`, sin hornear esa URL en código.
 */
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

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

async function request<T>(
  method: "GET" | "POST" | "PATCH" | "PUT",
  path: string,
  body?: unknown,
): Promise<T> {
  const headers: Record<string, string> = {};
  headers["Accept-Language"] = requestedLocale();
  if (body !== undefined) headers["Content-Type"] = "application/json";

  // Si la API no esta levantada, fetch rechaza antes de haber una respuesta. Sin
  // esto sale un TypeError crudo y cada vista lo cuenta a su manera; el unico
  // sitio que sabe de verdad que ha pasado es este.
  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/api${path}`, {
      method,
      headers,
      // Con el proxy de Vite todo es del mismo origen y "same-origin" bastaria,
      // pero explicitarlo hace que la aplicacion siga funcionando si algun dia
      // el frontend se sirve desde otro dominio que el backend.
      credentials: "include",
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(
      NO_RESPONSE,
      "network_unreachable",
      apiBaseUrl === ""
        ? 'La API no responde. Arrancala con "npm run dev" desde la raiz.'
        : `La API no responde en ${apiBaseUrl}.`,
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

    // Un login fallido tambien es 401, pero no significa que una sesion previa
    // haya caducado. En cualquier otra accion, sincronizamos inmediatamente el
    // shell con el servidor en vez de seguir mostrando un usuario fantasma.
    if (response.status === 401 && path !== "/auth/login") {
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
      message = "Tu sesion ha caducado o se ha cerrado. Vuelve a entrar para continuar.";
    }
    throw new ApiError(response.status, code, message, details);
  }

  // 204 en las acciones que no tienen nada que contar (salir, cambiar la
  // contrasena). Pedirle `json()` a un cuerpo vacio revienta, y seria un fallo
  // del cliente sobre una peticion que ha ido bien.
  if (response.status === 204) return undefined as T;

  return (await response.json()) as T;
}

const get = <T,>(path: string): Promise<T> => request<T>("GET", path);

export const api = {
  // ---------- sesion ----------

  /**
   * Quien soy, o null. Responde 200 con `user: null` cuando no hay sesion: no
   * tener cuenta es el estado normal de un visitante, no un error que la
   * interfaz tenga que gestionar como tal.
   */
  me: () => get<{ user: User | null }>("/auth/me").then((r) => r.user),

  login: (identifier: string, password: string) =>
    request<{ user: User; expiresAt: string }>("POST", "/auth/login", {
      identifier,
      password,
    }),

  logout: () => request<void>("POST", "/auth/logout"),

  changePassword: (newPassword: string) =>
    request<void>("POST", "/auth/password", { newPassword }),

  updateProfile: (body: { username?: string; email?: string; bio?: string }) =>
    request<User>("PATCH", "/auth/profile", body),

  users: () => get<{ items: UserAccount[] }>("/users").then((r) => r.items),

  createUser: (body: {
    username: string;
    email: string;
    role: UserRole;
    password: string;
  }) => request<UserAccount>("POST", "/users", body),

  updateUser: (
    id: string,
    body: {
      username?: string;
      email?: string;
      role?: UserRole;
      password?: string;
      canSignIn?: boolean;
      archived?: boolean;
    },
  ) => request<UserAccount>("PATCH", `/users/${id}`, body),

  systemStatus: () => get<SystemStatus>("/admin/system-status"),
  adminAuditLog: (limit = 20, offset = 0) => get<{ items: AdminAuditEntry[]; total: number; limit: number; offset: number }>(`/admin/audit-log?limit=${limit}&offset=${offset}`),

  // ---------- catalogo ----------

  knowledgeSpaces: () => get<{ items: KnowledgeSpace[] }>("/knowledge-spaces").then((r) => r.items),

  createKnowledgeSpace: (body: { code: string; name: string; description?: string }) =>
    request<KnowledgeSpace>("POST", "/knowledge-spaces", body),

  domains: (knowledgeSpace?: string) => {
    const query = knowledgeSpace ? `?knowledgeSpace=${encodeURIComponent(knowledgeSpace)}` : "";
    return get<{ items: Domain[] }>(`/domains${query}`).then((r) => r.items);
  },

  createDomain: (body: { code: string; name: string; description?: string; knowledgeSpace?: string }) =>
    request<Domain>("POST", "/domains", body),

  updateDomain: (code: string, body: { description: string }) =>
    request<Pick<Domain, "id" | "code" | "name" | "description">>(
      "PATCH",
      `/domains/${code}`,
      body,
    ),

  // El catalogo es unico: ni las clasificaciones, ni los tipos, ni los conceptos
  // cuelgan ya de un dominio. Lo unico que sigue haciendolo son las rutas.

  conceptKinds: () =>
    get<{ items: ConceptKind[] }>("/concept-kinds").then((r) => r.items),

  createConceptKind: (body: { code: string; label: string }) =>
    request<ConceptKind>("POST", "/concept-kinds", body),

  relationTypes: () =>
    get<{ items: RelationType[] }>("/relation-types").then((r) => r.items),

  concepts: (
    options: { q?: string; kind?: string; status?: string; usedByDomain?: string; knowledgeSpace?: string } = {},
  ) => {
    const params = new URLSearchParams({ limit: "500" });
    if (options.q) params.set("q", options.q);
    if (options.kind) params.set("kind", options.kind);
    if (options.status) params.set("status", options.status);
    // Lente, no pertenencia: acota a lo que estudian las rutas de ese dominio.
    if (options.usedByDomain) params.set("usedByDomain", options.usedByDomain);
    if (options.knowledgeSpace) params.set("knowledgeSpace", options.knowledgeSpace);
    return get<Paged<ConceptSummary>>(`/concepts?${params}`);
  },
  search: (q: string, options: { page?: number; space?: string; domain?: string } = {}) => { const params = new URLSearchParams({ q, page: String(options.page ?? 1) }); if (options.space) params.set("space", options.space); if (options.domain) params.set("domain", options.domain); return get<{ items: SearchResult[]; total: number; limit: number; offset: number }>(`/search?${params}`); },
  adaptivePath: (body: { targetConceptId: string; understoodConceptIds: string[]; learningConceptIds: string[] }) => request<AdaptivePath>("POST", "/adaptive-path", body),
  resolveConcepts: (conceptIds: string[]) => request<{ items: ResolvedConcept[] }>("POST", "/concepts/resolve", { conceptIds }).then((result) => result.items),
  resolveRoutes: (routeIds: string[]) => request<{ items: TrackedLearningRoute[] }>("POST", "/routes/resolve", { routeIds }).then((result) => result.items),

  /**
   * `locale` es opcional y, cuando se omite, el servidor decide por el header
   * `Accept-Language` de lectura. Un llamador que necesita un idioma DE
   * CONTENIDO concreto (el editor de propuestas, nunca la lectura casual) debe
   * pasarlo explicito: inferirlo del idioma de interfaz es justo el error que
   * mezclaba borradores de español e inglés.
   */
  concept: (slug: string, locale?: "es" | "en") =>
    get<ConceptDetail>(`/concepts/${slug}${locale !== undefined ? `?locale=${locale}` : ""}`),

  /**
   * Analisis derivado de un concepto: prerrequisitos, dependencias, afinidad,
   * distancia al fundamento y sitio en el mapa.
   *
   * Es UNA peticion para las siete secciones porque el servidor las calcula todas
   * sobre el mismo recorrido. Nada de lo que devuelve esta guardado en una columna.
   */
  conceptInsight: (slug: string, perspective?: GraphPerspective) => {
    const query = perspective !== undefined && perspective !== "all"
      ? `?perspective=${perspective}`
      : "";
    return get<ConceptInsight>(`/concepts/${slug}/insight${query}`);
  },

  /** Analisis derivado de una ruta. `null` si la ruta existe y aun no tiene bloques. */
  routeInsight: (slug: string) => get<RouteInsight | null>(`/routes/${slug}/insight`),

  /**
   * Caminos DERIVADOS entre dos conceptos. No son rutas de aprendizaje: las rutas
   * las escribe una persona y pasan por revision.
   */
  graphPaths: (from: string, to: string, options: { maxPaths?: number; maxDepth?: number } = {}) => {
    const params = new URLSearchParams({ from, to });
    if (options.maxPaths !== undefined) params.set("maxPaths", String(options.maxPaths));
    if (options.maxDepth !== undefined) params.set("maxDepth", String(options.maxDepth));
    return get<DerivedPaths>(`/graph/paths?${params}`);
  },

  correctConceptTranslation: (slug: string, locale: "en", name: string) =>
    request<{ name: string; locale: string; status: "manual" }>("PATCH", `/concepts/${slug}/translations/${locale}`, { name }),

  conceptTranslation: (slug: string, locale: "en") =>
    get<import("./types.js").ConceptTranslationReview>(`/concepts/${slug}/translations/${locale}`),

  translationsNeedingReview: () =>
    get<{ items: import("./types.js").TranslationReviewItem[]; total: number }>("/translations/review"),

  approveConceptTranslation: (slug: string, locale: "en") =>
    request<{ locale: string; status: "reviewed" }>("POST", `/concepts/${slug}/translations/${locale}/approve`),

  conceptVersions: (slug: string) =>
    get<{ items: ConceptVersionEntry[] }>(`/concepts/${slug}/versions`).then(
      (r) => r.items,
    ),

  graph: (knowledgeSpace?: string) => get<Graph>(`/graph${knowledgeSpace ? `?knowledgeSpace=${encodeURIComponent(knowledgeSpace)}` : ""}`),

  events: (limit = 25) => get<Paged<GraphEventEntry>>(`/events?limit=${limit}`),

  relations: (options: { concept?: string; status?: string } = {}) => {
    const params = new URLSearchParams({ limit: "500" });
    if (options.concept) params.set("concept", options.concept);
    // Sin `status` la API devuelve solo las vigentes. "deprecated" es lo que
    // hace falta para poder contar lo que dejo de ser cierto.
    if (options.status) params.set("status", options.status);
    return get<Paged<RelationSummary>>(`/relations?${params}`);
  },

  routes: (domain: string) =>
    get<{ items: LearningPathSummary[] }>(`/domains/${domain}/routes`).then((r) => r.items),

  route: (slug: string) => get<LearningPathDetail>(`/routes/${slug}`),
  pedagogyGoals: () => get<{ items: Array<{ code: string; labelEs: string; labelEn: string }> }>("/routes/pedagogy/goals").then((result) => result.items),
  pedagogySuggestions: (concepts: Array<{ conceptId: string; role: "primary" | "support"; required: boolean }>) => request<{ prerequisiteConcepts: Array<{ conceptId: string; slug: string; name: string; required: boolean; sources: string[] }>; outcomes: Array<{ conceptId: string; proficiency: "awareness" | "understanding"; source: string }>; alternativeCandidates: Array<{ pathId: string; slug: string; title: string; sharedOutcomes: number; source: string }> }>("POST", "/routes/pedagogy/suggestions", { concepts }),

  createRoute: (body: {
    domain: string;
    title: string;
    slug: string;
    description: string;
    status: LearningPathStatus;
  }) => request<LearningPathDetail>("POST", "/routes", body),

  updateRoute: (
    id: string,
    body: { title?: string; description?: string; status?: LearningPathStatus },
  ) => request<LearningPathDetail>("PATCH", `/routes/${id}`, body),

  replaceRouteBlocks: (
    id: string,
    blocks: Array<{
      position: number;
      title: string;
      intro: string;
      concepts: Array<{
        conceptId: string;
        role: LearningPathConceptRole;
        /** Encuadre de ESTE uso. No toca el concepto, que es compartido. */
        context?: string;
        required?: boolean;
      }>;
    }>,
  ) => request<LearningPathDetail>("PUT", `/routes/${id}/blocks`, { blocks }),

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
    targetSlug?: string;
    targetRelationId?: string;
    targetPathSlug?: string;
    target?: { sourceSlug: string; relationType: string; targetSlug: string };
  }) => request<Proposal>("POST", "/proposals", body),

  updateProposal: (id: string, payload: unknown) =>
    request<Proposal>("PATCH", `/proposals/${id}`, { payload }),

  revalidate: (id: string) =>
    request<{ report: ValidationReport; proposal: Proposal }>(
      "POST",
      `/proposals/${id}/validate`,
    ),

  rebase: (id: string) => request<Proposal>("POST", `/proposals/${id}/rebase`),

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
