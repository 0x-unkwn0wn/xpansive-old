import { randomUUID } from "node:crypto";
import type { Request, RequestHandler } from "express";
import { log } from "../lib/logger.js";

const REQUEST_ID_RE = /^[A-Za-z0-9._:-]{1,100}$/;

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      requestId: string;
    }
  }
}

function requestId(req: Request): string {
  const supplied = req.header("x-request-id");
  return supplied !== undefined && REQUEST_ID_RE.test(supplied) ? supplied : randomUUID();
}

/** Asigna correlacion y emite exactamente un resumen cuando termina la respuesta. */
export const observeRequest: RequestHandler = (req, res, next) => {
  const started = process.hrtime.bigint();
  req.requestId = requestId(req);
  res.setHeader("X-Request-Id", req.requestId);

  res.once("finish", () => {
    const durationMs = Number(process.hrtime.bigint() - started) / 1_000_000;
    log("info", {
      event: "http_request",
      requestId: req.requestId,
      method: req.method,
      // Sin query string: puede contener filtros privados o incluso tokens.
      path: req.path,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      ...(req.currentUser !== undefined ? { userId: req.currentUser.id } : {}),
    });
  });

  next();
};
