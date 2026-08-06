import { describe, expect, it } from "vitest";
import { LoginRateLimiter } from "../src/api/loginRateLimit.js";
import { TooManyRequestsError } from "../src/lib/errors.js";

function limiter(now: () => number) {
  return new LoginRateLimiter({
    windowMs: 10_000,
    maxFailuresPerIdentifier: 2,
    maxFailuresPerIp: 3,
    now,
  });
}

describe("proteccion del login", () => {
  it("bloquea un identificador aunque cambie la IP", () => {
    const guard = limiter(() => 1_000);
    guard.recordFailure("ip-1", " Autor ");
    guard.recordFailure("ip-2", "AUTOR");

    expect(() => guard.assertIdentifierAllowed("autor")).toThrow(TooManyRequestsError);
  });

  it("bloquea una IP que prueba identificadores distintos", () => {
    const guard = limiter(() => 1_000);
    for (const identifier of ["uno", "dos", "tres"]) {
      guard.recordFailure("ip-1", identifier);
    }

    expect(() => guard.assertIpAllowed("ip-1")).toThrow(TooManyRequestsError);
  });

  it("un acceso correcto limpia el contador de esa cuenta", () => {
    const guard = limiter(() => 1_000);
    guard.recordFailure("ip-1", "autor");
    guard.recordFailure("ip-2", "autor");
    guard.recordSuccess("AUTOR");

    expect(() => guard.assertIdentifierAllowed("autor")).not.toThrow();
  });

  it("permite volver a intentar al terminar la ventana", () => {
    let now = 1_000;
    const guard = limiter(() => now);
    guard.recordFailure("ip-1", "autor");
    guard.recordFailure("ip-2", "autor");
    now = 11_001;

    expect(() => guard.assertIdentifierAllowed("autor")).not.toThrow();
  });

  /**
   * La razon de existir de la separacion en dos comprobaciones. El cubo de una
   * cuenta lleno NO impide seguir intentando: eso lo decide el acierto, que
   * ocurre antes de que nadie mire este cubo. Si esto dejara de cumplirse,
   * cualquiera podria dejar fuera a cualquiera con diez peticiones.
   */
  it("un identificador saturado no bloquea la comprobacion previa de IP", () => {
    const guard = limiter(() => 1_000);
    guard.recordFailure("ip-1", "victima");
    guard.recordFailure("ip-2", "victima");

    // La peticion de la persona legitima llega desde una IP limpia: pasa la
    // unica comprobacion que se hace antes de verificar la contrasena.
    expect(() => guard.assertIpAllowed("ip-victima")).not.toThrow();
  });

  it("la IP se agota contando fallos de cuentas distintas, no de una sola", () => {
    const guard = limiter(() => 1_000);
    guard.recordFailure("ip-1", "uno");
    guard.recordFailure("ip-1", "dos");

    expect(() => guard.assertIpAllowed("ip-1")).not.toThrow();

    guard.recordFailure("ip-1", "tres");
    expect(() => guard.assertIpAllowed("ip-1")).toThrow(TooManyRequestsError);
  });
});
