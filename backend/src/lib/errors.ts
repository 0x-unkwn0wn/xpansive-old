/**
 * Errores de aplicacion con codigo HTTP y un codigo estable legible por el
 * cliente. Todo lo que la API responde como error deberia pasar por aqui: el
 * manejador de errores traduce estas clases y convierte cualquier otra cosa en
 * un 500 sin filtrar detalles internos.
 */

export interface AppErrorDetails {
  [key: string]: unknown;
}

export class AppError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: AppErrorDetails | undefined;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: AppErrorDetails,
  ) {
    super(message);
    this.name = new.target.name;
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/** 400 — la peticion no tiene la forma esperada. No se crea nada. */
export class BadRequestError extends AppError {
  constructor(message: string, details?: AppErrorDetails) {
    super(400, "bad_request", message, details);
  }
}

/** 401 — no hay sesion, o las credenciales no son correctas. */
export class UnauthorizedError extends AppError {
  constructor(message: string, details?: AppErrorDetails) {
    super(401, "unauthorized", message, details);
  }
}

/** 429 — el cliente ha repetido demasiadas veces una operacion costosa. */
export class TooManyRequestsError extends AppError {
  constructor(message: string, retryAfterSeconds: number) {
    super(429, "too_many_requests", message, { retryAfterSeconds });
  }
}

/** 403 — el usuario existe pero su rol no permite la accion. */
export class ForbiddenError extends AppError {
  constructor(message: string, details?: AppErrorDetails) {
    super(403, "forbidden", message, details);
  }
}

/** 404 — el recurso no existe. */
export class NotFoundError extends AppError {
  constructor(message: string, details?: AppErrorDetails) {
    super(404, "not_found", message, details);
  }
}

/**
 * 409 — la peticion es valida pero choca con el estado actual: una propuesta en
 * un estado que no admite la transicion, un slug ya tomado, una validacion que
 * falla al fusionar.
 */
export class ConflictError extends AppError {
  constructor(message: string, details?: AppErrorDetails) {
    super(409, "conflict", message, details);
  }
}

/**
 * 422 — la validacion automatica encontro errores que bloquean el avance de la
 * propuesta. Lleva el informe completo en `details.report`.
 */
export class ValidationBlockedError extends AppError {
  constructor(message: string, details?: AppErrorDetails) {
    super(422, "validation_blocked", message, details);
  }
}

/**
 * Codigos estables para los errores que lanza el propio Express antes de que la
 * peticion llegue a una ruta.
 */
const HTTP_ERROR_CODES: Record<number, string> = {
  400: "bad_request",
  413: "payload_too_large",
  415: "unsupported_media_type",
};

/**
 * Mensajes propios para los fallos que reconoce body-parser por su `type`. El
 * suyo es tecnico y viene en ingles: sirve para depurar, no para ensenarlo junto
 * al resto de mensajes de la API.
 */
const BODY_PARSER_MESSAGES: Record<string, string> = {
  "entity.parse.failed": "El cuerpo de la peticion no es JSON valido.",
  "entity.too.large": "El cuerpo de la peticion supera el limite admitido.",
  "encoding.unsupported": "La codificacion del cuerpo no esta soportada.",
};

/**
 * Traduce los errores de `http-errors` que produce `express.json()`: cuerpo que
 * no es JSON valido, cuerpo mayor que el limite, tipo de contenido que no toca.
 *
 * Sin esto salen como 500, que es mentir sobre de quien es la culpa: el cliente
 * mando algo mal y merece saberlo. Traen `status` y `expose: true`, que es la
 * senal de que el mensaje se puede ensenar sin filtrar nada interno.
 */
export function translateHttpError(error: unknown): AppError | null {
  if (typeof error !== "object" || error === null) return null;

  const httpError = error as {
    status?: unknown;
    statusCode?: unknown;
    expose?: unknown;
    type?: unknown;
    message?: unknown;
  };
  const status = typeof httpError.status === "number"
    ? httpError.status
    : typeof httpError.statusCode === "number"
      ? httpError.statusCode
      : null;

  if (status === null || status < 400 || status >= 500) return null;
  if (httpError.expose !== true) return null;

  const type = typeof httpError.type === "string" ? httpError.type : undefined;
  const raw = typeof httpError.message === "string" && httpError.message !== ""
    ? httpError.message
    : undefined;
  const known = type !== undefined ? BODY_PARSER_MESSAGES[type] : undefined;

  // El mensaje original queda en details: sirve para depurar y no estorba a
  // quien solo lee `message`.
  const details = known !== undefined && raw !== undefined ? { reason: raw } : undefined;

  return new AppError(
    status,
    HTTP_ERROR_CODES[status] ?? "bad_request",
    known ?? raw ?? "La peticion no se pudo procesar.",
    details,
  );
}

/**
 * Traduce los errores de integridad de Postgres que el usuario puede provocar
 * en errores legibles. El esquema es la ultima linea de defensa: si un trigger o
 * un indice unico salta, el cliente merece un 409 con contexto, no un 500 crudo.
 */
export function translateDatabaseError(error: unknown): AppError | null {
  if (typeof error !== "object" || error === null) return null;

  const pgError = error as { code?: string; constraint?: string; message?: string };
  const message = pgError.message ?? "";

  // Triggers que lanzan RAISE EXCEPTION -> clase P0001.
  //
  // Aqui se traducian tambien los tres de coherencia de dominio
  // (check_relation_domain y check_concept_kind_domain). La 0014 los elimino, asi
  // que sus ramas eran codigo que no podia ejecutarse: se retiran en vez de
  // dejarlas como red de un trigger que ya no existe.
  if (pgError.code === "P0001") {
    if (message.includes("inverse_type_id inconsistente")) {
      return new ConflictError(
        "El tipo inverso ya apunta a otro tipo distinto.",
        { constraint: "check_inverse_consistency" },
      );
    }
    if (message.includes("el head no puede apuntar a una version")) {
      return new ConflictError(message, { constraint: "check_head_points_to_current" });
    }
    // P0001 es tambien el codigo generico de cualquier RAISE EXCEPTION de
    // PL/pgSQL. Solo los triggers de negocio conocidos son conflictos que el
    // cliente puede corregir; traducir cualquier otro ocultaria un fallo interno
    // como 409 (por ejemplo, una excepcion al revocar sesiones).
    return null;
  }

  // 23505 unique_violation
  if (pgError.code === "23505") {
    const byConstraint: Record<string, string> = {
      concept_domain_id_slug_key:
        "Ya existe un concepto con ese slug en el dominio.",
      concept_version_concept_id_version_num_key:
        "Otro cambio sobre el mismo concepto se fusiono primero. Vuelve a intentarlo.",
      uniq_published_relation:
        "Ya existe una relacion publicada con ese origen, destino y tipo.",
      graph_event_domain_id_event_seq_key:
        "Colision al asignar el numero de evento. Vuelve a intentarlo.",
      review_proposal_id_reviewer_id_key:
        "Ya has revisado esta propuesta.",
      app_user_username_key: "Ese nombre de usuario ya existe.",
      app_user_email_key: "Ese email ya existe.",
      // Los indices sobre lower(...) de la 0027. Saltan antes que los de arriba
      // cuando la colision es solo de mayusculas, y el mensaje tiene que decir
      // por que se rechaza algo que "no se parece" a lo que ya hay.
      uniq_app_user_username_ci:
        "Ese nombre de usuario ya existe (no distinguimos mayusculas de minusculas).",
      uniq_app_user_email_ci:
        "Ese email ya existe (no distinguimos mayusculas de minusculas).",
    };
    const known = pgError.constraint !== undefined ? byConstraint[pgError.constraint] : undefined;
    return new ConflictError(known ?? "Violacion de unicidad.", {
      constraint: pgError.constraint,
    });
  }

  // 23514 check_violation
  if (pgError.code === "23514") {
    const byConstraint: Record<string, string> = {
      relation_version_check:
        "Una relacion no puede tener el mismo concepto como origen y destino.",
      concept_version_check:
        "No se puede publicar una version sin clasificacion (concept_kind).",
      evidence_check:
        "La evidencia debe respaldar exactamente una version: un concepto o una relacion.",
      app_user_email_shape_check:
        "El email debe ser una direccion de correo.",
    };
    const known = pgError.constraint !== undefined ? byConstraint[pgError.constraint] : undefined;
    return new ConflictError(known ?? "Violacion de una restriccion CHECK.", {
      constraint: pgError.constraint,
    });
  }

  // 23503 foreign_key_violation
  if (pgError.code === "23503") {
    return new ConflictError(
      "La peticion referencia una fila que no existe o dejaria datos colgando.",
      { constraint: pgError.constraint },
    );
  }

  return null;
}
