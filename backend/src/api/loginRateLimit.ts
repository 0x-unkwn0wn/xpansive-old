/**
 * Limite de intentos fallidos de login para una instancia de la API.
 *
 * Se cuentan por IP y por identificador normalizado: la primera frena a un
 * cliente que prueba muchas cuentas; la segunda frena ataques distribuidos
 * contra una cuenta concreta. Al desplegar varias replicas, este estado debe
 * moverse a un almacen compartido para que el limite sea global.
 */
import { TooManyRequestsError } from "../lib/errors.js";

interface Bucket {
  failures: number;
  resetsAt: number;
}

export interface LoginRateLimitOptions {
  windowMs: number;
  maxFailuresPerIdentifier: number;
  maxFailuresPerIp: number;
  now?: () => number;
}

const MAX_BUCKETS = 10_000;
const MESSAGE = "Demasiados intentos de acceso. Espera antes de volver a intentarlo.";

export class LoginRateLimiter {
  private readonly identifiers = new Map<string, Bucket>();
  private readonly ips = new Map<string, Bucket>();
  private readonly now: () => number;

  constructor(private readonly options: LoginRateLimitOptions) {
    this.now = options.now ?? Date.now;
  }

  assertAllowed(ip: string, identifier: string): void {
    const now = this.now();
    this.assertBucket(this.ips, ip, this.options.maxFailuresPerIp, now);
    this.assertBucket(
      this.identifiers,
      normalizeIdentifier(identifier),
      this.options.maxFailuresPerIdentifier,
      now,
    );
  }

  recordFailure(ip: string, identifier: string): void {
    const now = this.now();
    this.increment(this.ips, ip, now);
    this.increment(this.identifiers, normalizeIdentifier(identifier), now);
    this.prune(this.ips, now);
    this.prune(this.identifiers, now);
  }

  recordSuccess(identifier: string): void {
    this.identifiers.delete(normalizeIdentifier(identifier));
  }

  private assertBucket(
    buckets: Map<string, Bucket>,
    key: string,
    maximum: number,
    now: number,
  ): void {
    const bucket = buckets.get(key);
    if (bucket === undefined || bucket.resetsAt <= now || bucket.failures < maximum) return;

    throw new TooManyRequestsError(
      MESSAGE,
      Math.max(1, Math.ceil((bucket.resetsAt - now) / 1000)),
    );
  }

  private increment(buckets: Map<string, Bucket>, key: string, now: number): void {
    const current = buckets.get(key);
    if (current === undefined || current.resetsAt <= now) {
      buckets.set(key, { failures: 1, resetsAt: now + this.options.windowMs });
      return;
    }
    current.failures += 1;
  }

  private prune(buckets: Map<string, Bucket>, now: number): void {
    if (buckets.size <= MAX_BUCKETS) return;
    for (const [key, bucket] of buckets) {
      if (bucket.resetsAt <= now || buckets.size > MAX_BUCKETS) {
        buckets.delete(key);
      }
      if (buckets.size <= MAX_BUCKETS) return;
    }
  }
}

function normalizeIdentifier(identifier: string): string {
  return identifier.trim().toLowerCase();
}
