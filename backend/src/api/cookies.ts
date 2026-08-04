/**
 * La cookie de sesion.
 *
 * Tres atributos hacen el trabajo:
 *
 * - `httpOnly`: el JavaScript de la pagina no puede leerla. Guardar el token en
 *   `localStorage` lo dejaria al alcance de cualquier script inyectado; asi el
 *   navegador la manda pero nadie la ve.
 * - `sameSite=lax`: el navegador no adjunta la cookie en peticiones POST que
 *   nacen en otro sitio. Es la defensa CSRF de esta API, y por eso no hace falta
 *   ademas un token anti-CSRF: sin cookie, la peticion falsificada llega como
 *   anonima y se queda en un 401.
 * - `secure`: solo por HTTPS. Apagado por defecto porque en local se sirve por
 *   HTTP y con el puesto el navegador descartaria la cookie; se enciende con
 *   COOKIE_SECURE=true en cuanto esto viva detras de TLS.
 *
 * Leer se hace a mano: `cookie-parser` es una dependencia entera para partir una
 * cabecera por `;`, y aqui solo se lee una cookie.
 */
import type { Request, Response } from "express";
import { config } from "../config.js";

export const SESSION_COOKIE = "phoenix_session";

export function readSessionCookie(req: Request): string | null {
  const header = req.headers.cookie;
  if (header === undefined) return null;

  for (const part of header.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    if (part.slice(0, separator).trim() !== SESSION_COOKIE) continue;

    try {
      const value = decodeURIComponent(part.slice(separator + 1).trim());
      return value === "" ? null : value;
    } catch {
      // Una cabecera Cookie pertenece al cliente. Un escape porcentual roto no
      // debe convertirse en un 500 ni impedir que una ruta publica se lea.
      return null;
    }
  }

  return null;
}

export function setSessionCookie(res: Response, token: string, expiresAt: Date): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.secureCookies,
    path: "/",
    expires: expiresAt,
  });
}

/**
 * Borrar tiene que repetir los mismos atributos con los que se puso: el
 * navegador identifica una cookie por nombre, dominio y ruta, y una limpieza con
 * otra ruta dejaria la original viva.
 */
export function clearSessionCookie(res: Response): void {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.secureCookies,
    path: "/",
  });
}
