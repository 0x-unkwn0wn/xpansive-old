/**
 * Limite de intentos fallidos de login para una instancia de la API.
 *
 * Se cuentan por IP y por identificador normalizado: la primera frena a un
 * cliente que prueba muchas cuentas; la segunda frena ataques distribuidos
 * contra una cuenta concreta. Al desplegar varias replicas, este estado debe
 * moverse a un almacen compartido para que el limite sea global.
 *
 * LOS DOS CUBOS SE CONSULTAN EN MOMENTOS DISTINTOS, y esa es la decision que
 * sostiene el fichero:
 *
 *   - El de IP, ANTES de intentar nada (`assertIpAllowed`). Verificar una
 *     contrasena cuesta un scrypt a proposito, asi que quien ya ha fallado
 *     demasiado desde una direccion no debe poder seguir haciendo trabajar al
 *     servidor. Es lo que protege la CPU.
 *
 *   - El de identificador, SOLO DESPUES de que la contrasena resulte incorrecta
 *     (`assertIdentifierAllowed`). Consultarlo antes convertia el limite en un
 *     arma: diez contrasenas falsas contra "0x-unkwn0wn" y la cuenta propietaria
 *     se quedaba fuera quince minutos, indefinidamente, sin necesidad de tener
 *     cuenta para hacerlo. Ahora quien sabe su contrasena entra siempre, porque
 *     cuando el cubo se consulta el acierto ya ocurrio.
 *
 * El precio de mover esa comprobacion despues es que un atacante centrado en una
 * sola cuenta hace pagar un scrypt por intento aunque su cubo este lleno. Lo
 * cubre el limite por IP, que si corta antes: para sostener ese gasto haria
 * falta rotar direcciones, y entonces el cubo por identificador sigue negando
 * cada intento. Se paga CPU acotada a cambio de que nadie pueda cerrarle la
 * puerta a otro.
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

  /**
   * Se llama ANTES de verificar la contrasena: corta a quien ya ha gastado sus
   * intentos desde esta direccion sin pagar el scrypt.
   */
  assertIpAllowed(ip: string): void {
    this.assertBucket(this.ips, ip, this.options.maxFailuresPerIp, this.now());
  }

  /**
   * Se llama DESPUES de un fallo, nunca antes: quien acierta la contrasena no
   * pasa por aqui, y por eso nadie puede dejar fuera a otra persona llenandole
   * el cubo.
   */
  assertIdentifierAllowed(identifier: string): void {
    this.assertBucket(
      this.identifiers,
      normalizeIdentifier(identifier),
      this.options.maxFailuresPerIdentifier,
      this.now(),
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
