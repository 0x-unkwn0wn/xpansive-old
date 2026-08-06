/**
 * Validadores de forma escritos a mano.
 *
 * Distincion deliberada frente a validation/: aqui se comprueba que la *entrada*
 * tiene la forma esperada (tipos, campos obligatorios, longitudes) y se responde
 * 400 sin crear nada. La carpeta validation/ comprueba la *semantica* contra el
 * estado del grafo y su resultado vive en proposal.validation_report.
 *
 * Sin dependencias externas: los payloads del MVP son pequenos y una libreria de
 * esquemas no se paga a si misma todavia.
 */
import { BadRequestError } from "./errors.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const CODE_RE = /^[a-z0-9]+(_[a-z0-9]+)*$/;

export function asObject(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new BadRequestError(`"${path}" debe ser un objeto.`);
  }
  return value as Record<string, unknown>;
}

export function requireString(
  source: Record<string, unknown>,
  key: string,
  options: { min?: number; max?: number; path?: string } = {},
): string {
  const path = options.path ?? key;
  const raw = source[key];
  if (typeof raw !== "string") {
    throw new BadRequestError(`"${path}" es obligatorio y debe ser texto.`);
  }
  const value = raw.trim();
  const min = options.min ?? 1;
  if (value.length < min) {
    throw new BadRequestError(
      `"${path}" debe tener al menos ${min} caracter(es).`,
    );
  }
  if (options.max !== undefined && value.length > options.max) {
    throw new BadRequestError(
      `"${path}" no puede pasar de ${options.max} caracteres.`,
    );
  }
  return value;
}

export function optionalString(
  source: Record<string, unknown>,
  key: string,
  options: { max?: number; path?: string } = {},
): string | undefined {
  if (source[key] === undefined || source[key] === null) return undefined;
  return requireString(source, key, { ...options, min: 1 });
}

export function requireSlug(source: Record<string, unknown>, key: string): string {
  const value = requireString(source, key, { max: 120 });
  if (!SLUG_RE.test(value)) {
    throw new BadRequestError(
      `"${key}" debe ser un slug en minusculas separado por guiones (ej. "tcp", "control-de-flujo").`,
      { received: value },
    );
  }
  return value;
}

/**
 * Codigo de maquina de un catalogo: clasificaciones y tipos de relacion.
 *
 * Separado de `requireSlug` porque la convencion es otra y ya estaba fijada por
 * el seed: un slug de concepto lleva guiones porque es una URL
 * (`control-de-flujo`), y un codigo de catalogo lleva guion bajo porque es un
 * identificador (`abstract_concept`, `depends_on`). Validar los segundos con la
 * regla de los primeros rechazaria justo lo que el propio proyecto siembra.
 */
export function requireCode(source: Record<string, unknown>, key: string): string {
  const value = requireString(source, key, { max: 60 });
  if (!CODE_RE.test(value)) {
    throw new BadRequestError(
      `"${key}" debe ser un codigo en minusculas separado por guion bajo ` +
        `(ej. "protocol", "abstract_concept").`,
      { received: value },
    );
  }
  return value;
}

/**
 * Direccion de correo.
 *
 * La comprobacion es a proposito laxa — hay direcciones validas que ninguna
 * expresion razonable acepta — porque lo que tiene que garantizar no es que el
 * correo exista, sino que NO PUEDA CONFUNDIRSE CON UN USERNAME.
 *
 * El login busca por `lower(username) = $1 OR lower(email) = $1` (engine/auth.ts).
 * Mientras un email pudiera ser texto libre, cualquiera con cuenta podia poner
 * como suyo el username de otra persona y hacer que esa consulta devolviera dos
 * filas: la victima recibia un 401 con su contrasena correcta. Exigir la arroba
 * y un punto en el dominio separa los dos espacios de nombres del todo, porque
 * un username del sistema es un slug. El CHECK `app_user_email_shape_check` de
 * la migracion 0027 dice lo mismo en la base.
 */
export function requireEmail(
  source: Record<string, unknown>,
  key: string,
): string {
  const value = requireString(source, key, { max: 200 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
    throw new BadRequestError(
      `"${key}" debe ser una direccion de correo (ej. "ana@ejemplo.org").`,
      { received: value },
    );
  }
  return value;
}

export function requireUuid(value: unknown, path: string): string {
  if (typeof value !== "string" || !UUID_RE.test(value)) {
    throw new BadRequestError(`"${path}" debe ser un UUID.`, { received: value });
  }
  return value;
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_RE.test(value);
}

export function optionalStringArray(
  source: Record<string, unknown>,
  key: string,
  options: { maxItems?: number; maxLength?: number } = {},
): string[] | undefined {
  const raw = source[key];
  if (raw === undefined || raw === null) return undefined;
  if (!Array.isArray(raw)) {
    throw new BadRequestError(`"${key}" debe ser una lista de textos.`);
  }
  const maxItems = options.maxItems ?? 20;
  if (raw.length > maxItems) {
    throw new BadRequestError(`"${key}" no puede tener mas de ${maxItems} elementos.`);
  }
  const values: string[] = [];
  for (const [index, item] of raw.entries()) {
    if (typeof item !== "string" || item.trim().length === 0) {
      throw new BadRequestError(`"${key}[${index}]" debe ser texto no vacio.`);
    }
    const value = item.trim();
    if (options.maxLength !== undefined && value.length > options.maxLength) {
      throw new BadRequestError(
        `"${key}[${index}]" no puede pasar de ${options.maxLength} caracteres.`,
      );
    }
    if (values.some((existing) => existing.toLowerCase() === value.toLowerCase())) {
      throw new BadRequestError(`"${key}" tiene elementos repetidos: "${value}".`);
    }
    values.push(value);
  }
  return values;
}

export function requireEnum<T extends string>(
  source: Record<string, unknown>,
  key: string,
  allowed: readonly T[],
): T {
  const raw = source[key];
  if (typeof raw !== "string" || !allowed.includes(raw as T)) {
    throw new BadRequestError(
      `"${key}" debe ser uno de: ${allowed.join(", ")}.`,
      { received: raw },
    );
  }
  return raw as T;
}

/** Rechaza claves que el cliente no deberia estar mandando. */
export function rejectUnknownKeys(
  source: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
): void {
  const unknown = Object.keys(source).filter((key) => !allowed.includes(key));
  if (unknown.length > 0) {
    throw new BadRequestError(
      `"${path}" tiene campos no reconocidos: ${unknown.join(", ")}.`,
      { allowed },
    );
  }
}

export function parsePositiveInt(
  raw: unknown,
  fallback: number,
  options: { max?: number; path: string },
): number {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value) || value < 1) {
    throw new BadRequestError(`"${options.path}" debe ser un entero positivo.`, {
      received: raw,
    });
  }
  if (options.max !== undefined && value > options.max) {
    throw new BadRequestError(`"${options.path}" no puede pasar de ${options.max}.`);
  }
  return value;
}
