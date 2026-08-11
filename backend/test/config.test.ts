import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";

describe("configuracion", () => {
  it("rechaza puertos, URLs y booleanos invalidos", () => {
    expect(() => parseConfig({ PORT: "abc" })).toThrow(/PORT/);
    expect(() => parseConfig({ FRONTEND_ORIGIN: "no es una url" })).toThrow(/FRONTEND_ORIGIN/);
    expect(() => parseConfig({ COOKIE_SECURE: "si" })).toThrow(/COOKIE_SECURE/);
    expect(() => parseConfig({ FRONTEND_ORIGIN: "https://example.com/aplicacion" }))
      .toThrow(/FRONTEND_ORIGIN/);
  });

  it("normaliza el origen para que coincida exactamente con CORS", () => {
    expect(parseConfig({ FRONTEND_ORIGIN: "https://example.com/" }).frontendOrigin)
      .toBe("https://example.com");
  });

  it("exige cookies seguras en produccion", () => {
    expect(() => parseConfig({ NODE_ENV: "production", COOKIE_SECURE: "false" }))
      .toThrow(/COOKIE_SECURE/);
    expect(parseConfig({ NODE_ENV: "production" }).secureCookies).toBe(true);
  });

  it("valida los limites y el numero de proxies", () => {
    expect(() => parseConfig({ TRUST_PROXY_HOPS: "-1" })).toThrow(/TRUST_PROXY_HOPS/);
    expect(() => parseConfig({ LOGIN_RATE_LIMIT_IP_MAX: "0" }))
      .toThrow(/LOGIN_RATE_LIMIT_IP_MAX/);
    expect(() => parseConfig({ AGENT_RATE_LIMIT_MAX: "0" }))
      .toThrow(/AGENT_RATE_LIMIT_MAX/);
    expect(() => parseConfig({ MCP_ALLOWED_HOSTS: "," }))
      .toThrow(/MCP_ALLOWED_HOSTS/);
  });

  it("acepta credenciales PostgreSQL separadas sin interpolarlas en una URL", () => {
    const parsed = parseConfig({
      PGHOST: "database",
      PGPORT: "5432",
      PGUSER: "phoenix",
      PGPASSWORD: "clave-con:@/#%",
      PGDATABASE: "phoenix_knowledge",
    });

    expect(parsed.database).toEqual({
      host: "database",
      port: 5432,
      user: "phoenix",
      password: "clave-con:@/#%",
      database: "phoenix_knowledge",
    });
  });

  it("exige todas las credenciales PostgreSQL si se define PGHOST", () => {
    expect(() => parseConfig({ PGHOST: "database" })).toThrow(/PGUSER/);
  });

  it("usa Ollama local con limites aptos para una maquina de 8 GB", () => {
    const parsed = parseConfig({});
    expect(parsed.translation).toMatchObject({
      provider: "auto",
      ollamaUrl: "http://127.0.0.1:11434/",
      ollamaModel: "qwen3:4b-instruct",
      ollamaContextTokens: 8192,
    });
    expect(() => parseConfig({ TRANSLATION_PROVIDER: "otro" })).toThrow(/TRANSLATION_PROVIDER/);
  });
});
