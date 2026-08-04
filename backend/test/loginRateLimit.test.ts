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

    expect(() => guard.assertAllowed("ip-3", "autor")).toThrow(TooManyRequestsError);
  });

  it("bloquea una IP que prueba identificadores distintos", () => {
    const guard = limiter(() => 1_000);
    for (const identifier of ["uno", "dos", "tres"]) {
      guard.recordFailure("ip-1", identifier);
    }

    expect(() => guard.assertAllowed("ip-1", "cuatro")).toThrow(TooManyRequestsError);
  });

  it("un acceso correcto limpia el contador de esa cuenta", () => {
    const guard = limiter(() => 1_000);
    guard.recordFailure("ip-1", "autor");
    guard.recordFailure("ip-2", "autor");
    guard.recordSuccess("AUTOR");

    expect(() => guard.assertAllowed("ip-3", "autor")).not.toThrow();
  });

  it("permite volver a intentar al terminar la ventana", () => {
    let now = 1_000;
    const guard = limiter(() => now);
    guard.recordFailure("ip-1", "autor");
    guard.recordFailure("ip-2", "autor");
    now = 11_001;

    expect(() => guard.assertAllowed("ip-3", "autor")).not.toThrow();
  });
});
