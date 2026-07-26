/**
 * Middleware de la API: identidad simulada y manejo de errores.
 */
import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from "express";
import { db } from "../db/client.js";
import { findUserById } from "../engine/users.js";
import type { CurrentUser } from "../engine/users.js";
import {
  AppError,
  BadRequestError,
  NotFoundError,
  UnauthorizedError,
  translateDatabaseError,
  translateHttpError,
} from "../lib/errors.js";
import { isUuid } from "../lib/parse.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Usuario "actuando como", resuelto desde X-User-Id. */
      currentUser?: CurrentUser;
    }
  }
}

export const USER_HEADER = "x-user-id";

/**
 * Autenticacion simulada del MVP: se confia en la cabecera X-User-Id.
 *
 * No es un mecanismo de seguridad y no pretende serlo: cualquiera puede mandar
 * el id de un admin. Sirve para probar el flujo de colaboracion con varios roles
 * sin montar login. La API no debe salir de local mientras esto sea asi.
 *
 * Resuelve el usuario si la cabecera viene, y deja pasar si no: son las rutas
 * que escriben las que exigen identidad, y las de lectura son publicas.
 */
export const resolveCurrentUser: RequestHandler = (req, _res, next) => {
  const raw = req.header(USER_HEADER);
  if (raw === undefined || raw.trim() === "") {
    next();
    return;
  }

  const userId = raw.trim();
  if (!isUuid(userId)) {
    next(
      new UnauthorizedError(
        `La cabecera ${USER_HEADER} debe ser el UUID de un usuario. ` +
          `Consulta GET /api/users para ver los disponibles.`,
      ),
    );
    return;
  }

  findUserById(db, userId)
    .then((user) => {
      if (user === undefined) {
        next(
          new UnauthorizedError(
            `Ningun usuario con id ${userId}. Consulta GET /api/users.`,
          ),
        );
        return;
      }
      req.currentUser = user;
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

/** Exige identidad. Usar en toda ruta que escriba. */
export function requireUser(req: Request): CurrentUser {
  if (req.currentUser === undefined) {
    throw new UnauthorizedError(
      `Falta la cabecera ${USER_HEADER}. En el MVP no hay login: manda el id del ` +
        `usuario con el que quieres actuar (GET /api/users).`,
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
  _req: Request,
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
    res.status(appError.status).json({
      error: {
        code: appError.code,
        message: appError.message,
        ...(appError.details !== undefined ? { details: appError.details } : {}),
      },
    });
    return;
  }

  console.error("Error no controlado:", error);
  res.status(500).json({
    error: {
      code: "internal_error",
      message: "Error interno del servidor.",
    },
  });
};
