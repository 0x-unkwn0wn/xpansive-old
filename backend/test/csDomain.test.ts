/**
 * Integridad del dataset del dominio "cs".
 *
 * Estos tests no tocan la base de datos: comprueban que los datos del seed son
 * coherentes *antes* de intentar insertarlos. Cada invariante de aqui se
 * corresponde con una restriccion del esquema o con una regla de validacion de
 * la fase 4, asi que si el seed pasa estos tests deberia entrar limpio.
 */
import { describe, expect, it } from "vitest";
import * as cs from "../src/domain/seed/csDomain.js";
import * as sec from "../src/domain/seed/secDomain.js";

const conceptSlugs = new Set(cs.concepts.map((c) => c.slug));
const kindCodes = new Set(cs.conceptKinds.map((k) => k.code));
const typeByCode = new Map(cs.relationTypes.map((t) => [t.code, t]));
const sourceKeys = new Set(cs.sources.map((s) => s.key));

/** Aristas publicadas de un tipo concreto, como lista de adyacencia. */
function adjacencyFor(typeCode: string): Map<string, string[]> {
  const adjacency = new Map<string, string[]>();
  for (const r of cs.relations) {
    if (r.type !== typeCode) continue;
    const outgoing = adjacency.get(r.source) ?? [];
    outgoing.push(r.target);
    adjacency.set(r.source, outgoing);
  }
  return adjacency;
}

/** Devuelve el ciclo encontrado (como lista de slugs) o null si es aciclico. */
function findCycle(adjacency: Map<string, string[]>): string[] | null {
  const VISITING = 1;
  const DONE = 2;
  const state = new Map<string, number>();
  const stack: string[] = [];

  function visit(node: string): string[] | null {
    state.set(node, VISITING);
    stack.push(node);

    for (const next of adjacency.get(node) ?? []) {
      const seen = state.get(next);
      if (seen === VISITING) {
        return [...stack.slice(stack.indexOf(next)), next];
      }
      if (seen === undefined) {
        const cycle = visit(next);
        if (cycle !== null) return cycle;
      }
    }

    stack.pop();
    state.set(node, DONE);
    return null;
  }

  for (const node of adjacency.keys()) {
    if (state.get(node) === undefined) {
      const cycle = visit(node);
      if (cycle !== null) return cycle;
    }
  }
  return null;
}

describe("dataset: conceptos", () => {
  it("tiene un catalogo sustancial sin convertirse en un volcado enciclopedico", () => {
    expect(cs.concepts.length).toBeGreaterThanOrEqual(50);
    expect(cs.concepts.length).toBeLessThanOrEqual(75);
  });

  it("no repite slugs (UNIQUE (domain_id, slug))", () => {
    expect(conceptSlugs.size).toBe(cs.concepts.length);
  });

  it("no repite nombres, que confundiria al lector y al detector de duplicados", () => {
    const names = new Set(cs.concepts.map((c) => c.name.toLowerCase()));
    expect(names.size).toBe(cs.concepts.length);
  });

  it("usa slugs validos para una URL publica", () => {
    for (const c of cs.concepts) {
      expect(c.slug, `slug de "${c.name}"`).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it("todos tienen una clasificacion declarada (CHECK de published)", () => {
    for (const c of cs.concepts) {
      expect(kindCodes, `kind de "${c.slug}"`).toContain(c.kind);
    }
  });

  it("todos tienen resumen y cuerpo con contenido real", () => {
    for (const c of cs.concepts) {
      expect(c.summary.length, `summary de "${c.slug}"`).toBeGreaterThan(40);
      expect(c.body.length, `body de "${c.slug}"`).toBeGreaterThan(150);
    }
  });

  it("todos estan respaldados por al menos una fuente existente", () => {
    for (const c of cs.concepts) {
      expect(c.sources ?? [], `fuentes de "${c.slug}"`).not.toHaveLength(0);
      for (const key of c.sources ?? []) {
        expect(sourceKeys, `fuente "${key}" de "${c.slug}"`).toContain(key);
      }
    }
  });

  it("ningun alias coincide con el nombre de otro concepto", () => {
    const namesBySlug = new Map(cs.concepts.map((c) => [c.name.toLowerCase(), c.slug]));
    for (const c of cs.concepts) {
      for (const alias of c.aliases ?? []) {
        const owner = namesBySlug.get(alias.toLowerCase());
        expect(owner ?? c.slug, `alias "${alias}" de "${c.slug}"`).toBe(c.slug);
      }
    }
  });

  it("ejercita las clasificaciones que declara", () => {
    const used = new Set(cs.concepts.map((c) => c.kind));
    for (const kind of cs.conceptKinds) {
      expect(used, `clasificacion "${kind.code}" sin usar`).toContain(kind.code);
    }
  });

  /**
   * Aqui se fijaba el reparto entre clasificaciones genericas del motor y
   * propias de "cs", porque mover una de lado era una decision de modelado que
   * no debia colarse en un commit de otra cosa. La 0014 disolvio el reparto: no
   * hay clasificaciones de un dominio, porque no hay conceptos de un dominio.
   *
   * Lo que queda por fijar es que el dataset no reintroduzca por la puerta de
   * atras una taxonomia paralela: las clasificaciones que declara son las que
   * usa, ni una mas.
   */
  it("declara exactamente las clasificaciones que usan sus conceptos", () => {
    const declared = cs.conceptKinds.map((kind) => kind.code).sort();
    const used = [...new Set(cs.concepts.map((concept) => concept.kind))].sort();

    expect(declared).toEqual(used);
  });
});

describe("dataset: tipos de relacion", () => {
  it("no repite codigos", () => {
    expect(typeByCode.size).toBe(cs.relationTypes.length);
  });

  it("declara inversas mutuas y existentes (trigger check_inverse_consistency)", () => {
    for (const t of cs.relationTypes) {
      if (t.inverse === undefined) continue;
      const inverse = typeByCode.get(t.inverse);
      expect(inverse, `inversa "${t.inverse}" de "${t.code}"`).toBeDefined();
      expect(inverse?.inverse, `inversa de "${t.inverse}"`).toBe(t.code);
    }
  });

  it("los tipos simetricos no apuntan a una inversa distinta de si mismos (CHECK del DDL)", () => {
    for (const t of cs.relationTypes) {
      if (t.isSymmetric !== true) continue;
      expect(t.inverse ?? t.code, `inversa de "${t.code}"`).toBe(t.code);
    }
  });

  it("las inversas comparten cardinalidad y politica de ciclos", () => {
    for (const t of cs.relationTypes) {
      if (t.inverse === undefined || t.inverse === t.code) continue;
      const inverse = typeByCode.get(t.inverse);
      expect(inverse?.cardinality ?? "many-to-many").toBe(t.cardinality ?? "many-to-many");
      expect(inverse?.allowCycles ?? false).toBe(t.allowCycles ?? false);
    }
  });
});

describe("dataset: relaciones", () => {
  it("apunta siempre a conceptos sembrados (regla: huerfano)", () => {
    for (const r of cs.relations) {
      expect(conceptSlugs, `source de ${r.source} -${r.type}-> ${r.target}`).toContain(r.source);
      expect(conceptSlugs, `target de ${r.source} -${r.type}-> ${r.target}`).toContain(r.target);
    }
  });

  it("usa siempre un tipo declarado", () => {
    for (const r of cs.relations) {
      expect(typeByCode.has(r.type), `tipo "${r.type}"`).toBe(true);
    }
  });

  it("no contiene auto-relaciones (regla: auto-relacion / CHECK del DDL)", () => {
    for (const r of cs.relations) {
      expect(r.source, `${r.source} -${r.type}-> ${r.target}`).not.toBe(r.target);
    }
  });

  it("no contiene duplicados (regla: duplicado / uniq_published_relation)", () => {
    const seen = new Set<string>();
    for (const r of cs.relations) {
      const key = `${r.source}|${r.type}|${r.target}`;
      expect(seen, `duplicado ${key}`).not.toContain(key);
      seen.add(key);
    }
  });

  it("no declara la ida y la vuelta de un tipo simetrico", () => {
    const seen = new Set<string>();
    for (const r of cs.relations) {
      if (typeByCode.get(r.type)?.isSymmetric !== true) continue;
      const key = [r.source, r.target].sort().join("|") + `|${r.type}`;
      expect(seen, `arista simetrica repetida: ${key}`).not.toContain(key);
      seen.add(key);
    }
  });

  it("no crea ciclos en los tipos con allow_cycles=false (regla: ciclo ilegal)", () => {
    for (const t of cs.relationTypes) {
      if (t.allowCycles === true) continue;
      const cycle = findCycle(adjacencyFor(t.code));
      expect(cycle, `ciclo en "${t.code}": ${cycle?.join(" -> ")}`).toBeNull();
    }
  });

  it("respeta la cardinalidad one-to-one (regla: cardinalidad)", () => {
    for (const t of cs.relationTypes) {
      if (t.cardinality !== "one-to-one") continue;
      const sources = new Map<string, number>();
      const targets = new Map<string, number>();
      for (const r of cs.relations) {
        if (r.type !== t.code) continue;
        sources.set(r.source, (sources.get(r.source) ?? 0) + 1);
        targets.set(r.target, (targets.get(r.target) ?? 0) + 1);
      }
      for (const [slug, count] of sources) {
        expect(count, `"${slug}" tiene ${count} relaciones "${t.code}" salientes`).toBe(1);
      }
      for (const [slug, count] of targets) {
        expect(count, `"${slug}" tiene ${count} relaciones "${t.code}" entrantes`).toBe(1);
      }
    }
  });

  it("no deja ningun concepto aislado del grafo", () => {
    const connected = new Set<string>();
    for (const r of cs.relations) {
      connected.add(r.source);
      connected.add(r.target);
    }
    for (const slug of conceptSlugs) {
      expect(connected, `concepto aislado: "${slug}"`).toContain(slug);
    }
  });
});

describe("dataset: usuarios y fuentes", () => {
  it("el autor del seed esta entre los usuarios", () => {
    const usernames = cs.users.map((u) => u.username);
    expect(usernames).toContain(cs.seedAuthorUsername);
  });

  it("cubre los tres roles del MVP", () => {
    const roles = new Set(cs.users.map((u) => u.role));
    expect([...roles].sort()).toEqual(["admin", "contributor", "reviewer"]);
  });

  it("no repite username ni email (UNIQUE del DDL)", () => {
    expect(new Set(cs.users.map((u) => u.username)).size).toBe(cs.users.length);
    expect(new Set(cs.users.map((u) => u.email)).size).toBe(cs.users.length);
  });

  it("no repite keys ni titulos de fuente", () => {
    expect(sourceKeys.size).toBe(cs.sources.length);
    expect(new Set(cs.sources.map((s) => s.title)).size).toBe(cs.sources.length);
  });

  it("cada fuente tiene url o cita (CHECK del DDL)", () => {
    for (const s of cs.sources) {
      const hasReference = s.url !== undefined || s.citation !== undefined;
      expect(hasReference, `fuente "${s.key}" sin url ni cita`).toBe(true);
    }
  });

  it("no declara fuentes que nadie use", () => {
    const used = new Set(cs.concepts.flatMap((c) => c.sources ?? []));
    for (const key of sourceKeys) {
      expect(used, `fuente "${key}" sin usar`).toContain(key);
    }
  });
});

describe("dataset: rutas de aprendizaje", () => {
  const allPaths = [...cs.learningPaths, ...sec.learningPaths];
  const blocks = allPaths.flatMap((path) =>
    path.blocks.map((block, index) => ({
      path,
      block,
      label: `${path.slug} bloque ${index + 1}`,
    })),
  );

  it("no repite slug de ruta (UNIQUE del DDL)", () => {
    const slugs = allPaths.map((path) => path.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("SEC conserva su identidad editorial y ofrece varias rutas", () => {
    expect(sec.domainCode).toBe("sec");
    expect(sec.domainName).toBe("Ciberseguridad");
    expect(sec.learningPaths.length).toBeGreaterThanOrEqual(4);
  });

  it("cada bloque apunta a conceptos sembrados y tiene al menos un primary", () => {
    for (const { block, label } of blocks) {
      expect(block.concepts, `${label}: sin conceptos`).not.toHaveLength(0);
      expect(
        block.concepts.some((concept) => concept.role === "primary"),
        `${label}: sin ningun concepto primary`,
      ).toBe(true);
      for (const concept of block.concepts) {
        expect(conceptSlugs, `${label}: concepto "${concept.slug}"`).toContain(concept.slug);
      }
    }
  });

  it("no repite un concepto dentro del mismo bloque (uniq_block_concept)", () => {
    for (const { block, label } of blocks) {
      const slugs = block.concepts.map((concept) => concept.slug);
      expect(new Set(slugs).size, `${label}: concepto repetido`).toBe(slugs.length);
    }
  });

  it("cada bloque es una introduccion editorial breve", () => {
    for (const { block, label } of blocks) {
      const words = block.intro.trim().split(/\s+/).filter(Boolean);
      expect(block.intro, `${label}: sin texto editorial`).not.toBe("");
      expect(words.length, `${label}: intro demasiado corta`).toBeGreaterThanOrEqual(35);
      expect(words.length, `${label}: intro demasiado larga`).toBeLessThanOrEqual(120);
      expect(block.intro, `${label}: no debe tener varios parrafos`).not.toMatch(/\n\s*\n/);
    }
  });

  it("la introduccion no usa sintaxis de articulo ni preguntas de cierre", () => {
    for (const { block, label } of blocks) {
      expect(block.intro, `${label}: no debe enlazar como cuerpo de articulo`).not.toMatch(
        /\[\[[a-z0-9-]+\]\]/,
      );
      expect(block.intro, `${label}: no debe contener lista de preguntas`).not.toMatch(/\?/);
    }
  });
});
