import type { RequestHandler } from "express";
import { TooManyRequestsError } from "../lib/errors.js";

interface Bucket { count: number; resetsAt: number }

/** Límite HTTP simple por IP para la superficie pública orientada a agentes. */
export function agentRateLimit(options: { windowMs: number; maxRequests: number }): RequestHandler {
  const buckets = new Map<string, Bucket>();

  return (req, _res, next) => {
    const now = Date.now();
    const key = req.ip || req.socket.remoteAddress || "unknown";
    const current = buckets.get(key);
    const bucket = current === undefined || current.resetsAt <= now
      ? { count: 0, resetsAt: now + options.windowMs }
      : current;

    bucket.count += 1;
    buckets.set(key, bucket);

    if (buckets.size > 10_000) {
      for (const [ip, candidate] of buckets) {
        if (candidate.resetsAt <= now) buckets.delete(ip);
      }
    }

    if (bucket.count > options.maxRequests) {
      next(new TooManyRequestsError(
        "Demasiadas consultas públicas. Espera antes de volver a intentarlo.",
        Math.max(1, Math.ceil((bucket.resetsAt - now) / 1000)),
      ));
      return;
    }
    next();
  };
}
