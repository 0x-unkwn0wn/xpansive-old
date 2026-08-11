/**
 * Middleware de la API: identidad simulada y manejo de errores.
 */
import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from "express";
import { resolveSession } from "../engine/sessions.js";
import { resolvePersonalApiToken } from "../engine/apiTokens.js";
import { db } from "../db/client.js";
import type { CurrentUser } from "../engine/users.js";
import {
  AppError,
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
  translateDatabaseError,
  translateHttpError,
} from "../lib/errors.js";
import { clearSessionCookie, readSessionCookie } from "./cookies.js";
import { errorFields, log } from "../lib/logger.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Usuario de la sesion, si la cookie trae una viva. */
      currentUser?: CurrentUser;
      /** Token de la sesion en curso. Lo necesita el logout para cerrarla. */
      sessionToken?: string;
    }
  }
}

/**
 * Resuelve la sesion de la cookie, si la hay.
 *
 * No exige nada: LEER ES PUBLICO Y ANONIMO, y son las rutas que escriben las que
 * llaman a `requireUser`. Una cookie caducada o desconocida tampoco es un error
 * aqui — se limpia y la peticion sigue como anonima. Devolver 401 al que solo
 * queria leer un articulo, porque su sesion vencio anoche, seria castigarle por
 * haber tenido cuenta.
 */
export const resolveCurrentUser: RequestHandler = (req, res, next) => {
  const authorization = req.header("authorization");
  if (authorization !== undefined) {
    const match = /^Bearer ([^\s]+)$/.exec(authorization);
    if (match === null) { next(new UnauthorizedError("La cabecera Authorization debe usar Bearer.")); return; }
    resolvePersonalApiToken(db, match[1]!).then((user) => {
      if (user === undefined) { next(new UnauthorizedError("El token no es valido, ha expirado o fue revocado.")); return; }
      req.currentUser = user; next();
    }).catch(next);
    return;
  }
  const token = readSessionCookie(req);
  if (token === null) {
    next();
    return;
  }

  resolveSession(token)
    .then((user) => {
      if (user === undefined) {
        clearSessionCookie(res);
        next();
        return;
      }
      req.currentUser = user;
      req.sessionToken = token;
      next();
    })
    .catch(next);
};

/**
 * Lee un parametro de ruta como texto. Express 5 los tipa como
 * `string | string[] | undefined`, asi que sin esto cada ruta tendria que
 * repetir la misma comprobacion.
 */
export function pathParam(req: Request, name: string): string {
  const params = req.params as Record<string, string | string[] | undefined>;
  const value = params[name];
  if (typeof value !== "string" || value.trim() === "") {
    throw new BadRequestError(`Falta el parametro de ruta "${name}".`);
  }
  return value;
}

/** Exige sesion. Usar en toda ruta que escriba. */
export function requireUser(req: Request): CurrentUser {
  if (req.currentUser === undefined) {
    throw new UnauthorizedError(
      "Hace falta una sesion para esto. Entra con tu cuenta en POST /api/auth/login. " +
        "Leer el grafo no necesita cuenta; proponer, revisar y fusionar, si.",
    );
  }
  return req.currentUser;
}

/**
 * Envuelve un handler asincrono para que sus rechazos lleguen al manejador de
 * errores. Express 5 ya propaga promesas rechazadas, pero hacerlo explicito
 * evita depender de ese detalle en cada ruta.
 */
export function handler(
  fn: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    fn(req, res).catch(next);
  };
}

/**
 * Ruta inexistente. No serializa el sobre por su cuenta: delega en
 * `errorHandler` para que exista un unico sitio en el backend que decida como
 * se ve un error. Coincidir por disciplina es como acaban divergiendo.
 */
export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`No existe la ruta ${req.method} ${req.path}.`));
};

/**
 * Manejador unico de errores. Todo lo que no sea un AppError conocido ni un
 * error de integridad traducible sale como 500 sin detalles internos, pero se
 * registra completo en el servidor.
 */
export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }

  const appError =
    error instanceof AppError
      ? error
      : (translateHttpError(error) ?? translateDatabaseError(error));

  if (appError !== null) {
    const retryAfter = appError.details?.["retryAfterSeconds"];
    if (appError.status === 429 && typeof retryAfter === "number") {
      res.setHeader("Retry-After", String(retryAfter));
    }
    res.status(appError.status).json({
      error: {
        code: appError.code,
        message: appError.message,
        ...(appError.details !== undefined ? { details: appError.details } : {}),
      },
    });
    return;
  }

  log("error", {
    event: "unhandled_error",
    requestId: req.requestId,
    method: req.method,
    path: req.path,
    ...(req.currentUser !== undefined ? { userId: req.currentUser.id } : {}),
    ...errorFields(error),
  });
  res.status(500).json({
    error: {
      code: "internal_error",
      message: "Error interno del servidor.",
    },
  });
};
