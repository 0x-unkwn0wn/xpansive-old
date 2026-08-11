import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");

describe("recursos públicos para clientes no visuales", () => {
  it("incluye llms.txt y robots.txt como archivos reales del build", () => {
    expect(readFileSync(resolve(root, "public/llms.txt"), "utf8")).toContain("Agent REST API:");
    expect(readFileSync(resolve(root, "public/robots.txt"), "utf8")).toContain("Allow: /llms.txt");
  });

  it("mantiene el fallback SPA después de las excepciones de Nginx", () => {
    const nginx = readFileSync(resolve(root, "../deploy/nginx.conf"), "utf8");
    expect(nginx).toContain("location = /llms.txt");
    expect(nginx).toContain("location = /robots.txt");
    expect(nginx).toContain("location /api/");
    expect(nginx).toContain("location = /mcp");
    expect(nginx.indexOf("location = /llms.txt")).toBeLessThan(nginx.lastIndexOf("try_files $uri $uri/ /index.html"));
  });
});
