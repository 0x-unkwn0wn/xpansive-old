import { describe, expect, it } from "vitest";
import * as ai from "../src/domain/seed/aiDomain.js";
import * as cs from "../src/domain/seed/csDomain.js";

describe("área Inteligencia Artificial", () => {
  it("tiene una identidad de dominio coherente", () => {
    expect(ai.domainCode).toBe("ai");
    expect(ai.domainName).toBe("Inteligencia Artificial");
    expect(ai.domainDescription.length).toBeGreaterThan(20);
  });

  it("mantiene conceptos, fuentes y rutas identificables sin duplicados", () => {
    const conceptSlugs = ai.concepts.map((concept) => concept.slug);
    const conceptNames = ai.concepts.map((concept) => concept.name.toLowerCase());
    const sourceKeys = ai.sources.map((source) => source.key);
    const routeSlugs = ai.learningPaths.map((route) => route.slug);

    expect(new Set(conceptSlugs).size).toBe(conceptSlugs.length);
    expect(new Set(conceptNames).size).toBe(conceptNames.length);
    expect(new Set(sourceKeys).size).toBe(sourceKeys.length);
    expect(new Set(routeSlugs).size).toBe(routeSlugs.length);
  });

  it("usa slugs válidos para una URL pública", () => {
    for (const concept of ai.concepts) {
      expect(concept.slug, `slug de "${concept.name}"`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
    for (const route of ai.learningPaths) {
      expect(route.slug, `slug de "${route.title}"`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("aporta al menos cuatro rutas publicadas con contenido sustancial", () => {
    expect(ai.learningPaths.length).toBeGreaterThanOrEqual(4);
    for (const route of ai.learningPaths) {
      expect(route.status).toBe("published");
      expect(route.blocks.length).toBeGreaterThanOrEqual(2);
      for (const block of route.blocks) {
        expect(block.concepts.length, `${route.slug}: bloque "${block.title}" sin conceptos`).toBeGreaterThan(0);
        expect(
          block.concepts.some((concept) => concept.role === "primary"),
          `${route.slug}: bloque "${block.title}" sin ningún concepto primary`,
        ).toBe(true);
        const slugsInBlock = block.concepts.map((concept) => concept.slug);
        expect(new Set(slugsInBlock).size, `${route.slug}: bloque "${block.title}" repite un concepto`).toBe(slugsInBlock.length);
      }
    }
  });

  it("todos los conceptos tienen contenido real y al menos una fuente existente", () => {
    const sourceKeys = new Set(ai.sources.map((source) => source.key));
    for (const concept of ai.concepts) {
      expect(concept.summary.length, `summary de "${concept.slug}"`).toBeGreaterThan(40);
      expect(concept.body.length, `body de "${concept.slug}"`).toBeGreaterThan(150);
      expect(concept.sources ?? [], `fuentes de "${concept.slug}"`).not.toHaveLength(0);
      for (const key of concept.sources ?? []) {
        expect(sourceKeys, `fuente "${key}" de "${concept.slug}"`).toContain(key);
      }
    }
  });

  it("usa siempre una clasificación y un tipo de relación del catálogo global", () => {
    const kindCodes = new Set(cs.conceptKinds.map((kind) => kind.code));
    const typeCodes = new Set(cs.relationTypes.map((type) => type.code));
    for (const concept of ai.concepts) {
      expect(kindCodes, `kind de "${concept.slug}"`).toContain(concept.kind);
    }
    for (const relation of ai.relations) {
      expect(typeCodes, `tipo "${relation.type}"`).toContain(relation.type);
    }
  });

  it("cada fuente tiene url o cita y está usada por al menos un concepto", () => {
    const used = new Set(ai.concepts.flatMap((concept) => concept.sources ?? []));
    for (const source of ai.sources) {
      expect(source.url !== undefined || source.citation !== undefined, `fuente "${source.key}" sin url ni cita`).toBe(true);
      expect(used, `fuente "${source.key}" sin usar`).toContain(source.key);
    }
  });

  it("no contiene relaciones auto-referenciadas ni duplicadas", () => {
    const seen = new Set<string>();
    for (const relation of ai.relations) {
      expect(relation.source, `${relation.source} -${relation.type}-> ${relation.target}`).not.toBe(relation.target);
      const key = `${relation.source}|${relation.type}|${relation.target}`;
      expect(seen, `relación duplicada ${key}`).not.toContain(key);
      seen.add(key);
    }
  });

  it("no deja ningún concepto propio aislado del grafo", () => {
    const connected = new Set(ai.relations.flatMap((relation) => [relation.source, relation.target]));
    for (const concept of ai.concepts) {
      expect(connected, `concepto aislado: "${concept.slug}"`).toContain(concept.slug);
    }
  });

  /**
   * "ai" reutiliza conceptos ya sembrados por data-ai (modernDomains),
   * data-platforms y responsible-tech (expansionDomains) en vez de duplicarlos.
   * seedAi corre despues de ambos (ver seedOrder.test.ts), asi que estos slugs
   * ya existen cuando el seed real se ejecuta.
   */
  it("solo enlaza conceptos definidos aquí o ya sembrados por capas anteriores", () => {
    const local = new Set(ai.concepts.map((concept) => concept.slug));
    const previousCatalog = new Set([
      "machine-learning", "neural-network", "supervised-learning", "generative-ai",
      "model-evaluation", "mlops", "retrieval-augmented-generation",
      "algorithmic-bias", "explainability",
    ]);
    const known = (slug: string) => local.has(slug) || previousCatalog.has(slug);

    for (const relation of ai.relations) {
      expect(known(relation.source), `origen desconocido: ${relation.source}`).toBe(true);
      expect(known(relation.target), `destino desconocido: ${relation.target}`).toBe(true);
    }
    for (const concept of ai.learningPaths.flatMap((path) => path.blocks.flatMap((block) => block.concepts))) {
      expect(known(concept.slug), `concepto de ruta desconocido: ${concept.slug}`).toBe(true);
    }
  });
});
