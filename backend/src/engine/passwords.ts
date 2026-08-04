/**
 * Contrasenas: derivacion y verificacion.
 *
 * Con `scrypt` de `node:crypto` y sin dependencias. La regla del proyecto es no
 * anadir dependencias que no se paguen, y las alternativas habituales (bcrypt,
 * argon2) son modulos nativos que hay que compilar en cada maquina. scrypt esta
 * en la biblioteca estandar, es una KDF con coste de memoria — que es justo lo
 * que encarece el hardware dedicado a probar contrasenas — y esta especificada
 * en la RFC 7914.
 *
 * El hash guardado lleva sus parametros dentro:
 *
 *     scrypt$16384$8$1$<sal en base64>$<clave en base64>
 *
 * Asi se pueden endurecer los parametros manana sin invalidar lo ya guardado:
 * cada hash se verifica con los suyos, no con los actuales.
 */
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { BadRequestError } from "../lib/errors.js";

const scryptAsync = promisify(scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number,
  options: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

/** Parametros para las contrasenas NUEVAS. Los viejos hashes usan los suyos. */
const PARAMS = { N: 16384, r: 8, p: 1 } as const;
const KEY_LENGTH = 32;
const SALT_LENGTH = 16;

/**
 * scrypt necesita del orden de 128 * N * r bytes. Con los parametros de arriba
 * son ~16 MiB, por encima del limite por defecto de Node (32 MiB solo en
 * algunas versiones), asi que se declara explicito y con holgura para que subir
 * N mas adelante no falle por esto.
 */
const MAX_MEMORY = 64 * 1024 * 1024;

export const MIN_PASSWORD_LENGTH = 10;

/**
 * Longitud minima y nada mas. Las reglas de composicion ("una mayuscula, un
 * numero, un simbolo") empujan a la gente hacia contrasenas cortas y previsibles
 * que ademas apunta en un papel; la longitud es lo unico que de verdad las
 * encarece. Es el consejo actual del NIST (SP 800-63B).
 */
export function assertPasswordAcceptable(password: string): void {
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new BadRequestError(
      `La contrasena debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
      { minLength: MIN_PASSWORD_LENGTH },
    );
  }
  // Un limite alto, pero limite: sin el, una cadena de megabytes convierte cada
  // intento de login en trabajo gratis para el servidor.
  if (password.length > 200) {
    throw new BadRequestError("La contrasena no puede pasar de 200 caracteres.");
  }
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const key = await scryptAsync(password, salt, KEY_LENGTH, {
    ...PARAMS,
    maxmem: MAX_MEMORY,
  });

  return [
    "scrypt",
    PARAMS.N,
    PARAMS.r,
    PARAMS.p,
    salt.toString("base64"),
    key.toString("base64"),
  ].join("$");
}

/**
 * Compara en tiempo constante. Devuelve false ante un hash ausente o ilegible en
 * vez de lanzar: para quien llama, "esta cuenta no puede entrar" y "la contrasena
 * no es esa" son el mismo desenlace, y distinguirlos hacia fuera contaria si una
 * cuenta tiene acceso configurado.
 */
export async function verifyPassword(
  password: string,
  stored: string | null,
): Promise<boolean> {
  if (stored === null) return false;

  const parts = stored.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") return false;

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  if (!Number.isInteger(N) || !Number.isInteger(r) || !Number.isInteger(p)) {
    return false;
  }

  const salt = Buffer.from(parts[4]!, "base64");
  const expected = Buffer.from(parts[5]!, "base64");
  if (salt.length === 0 || expected.length === 0) return false;

  const actual = await scryptAsync(password, salt, expected.length, {
    N,
    r,
    p,
    maxmem: MAX_MEMORY,
  });

  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
