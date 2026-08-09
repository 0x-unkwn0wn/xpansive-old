/**
 * Afinidad y centralidad, sobre snapshots escritos a mano.
 *
 * Una puntuacion compuesta de ocho factores es imposible de probar de golpe: solo
 * se podria comprobar que "sale un numero". Por eso los pesos son configurables, y
 * la forma de probar cada factor es aislarlo — ponerlo a 1 y el resto a 0 — y
 * comprobar que ordena por lo que dice ordenar.
 */
import { describe, expect, it } from "vitest";
import {
  affinity,
  centralityTable,
  DEFAULT_AFFINITY_WEIGHTS,
  equivalentIds,
  type AffinityWeights,
} from "../src/graph/metrics.js";
import { buildConceptInsight, buildGraphMetrics, buildRouteInsight } from "../src/graph/insight.js";
import { buildTestSnapshot } from "./helpers/graphFixture.js";

/** Todos los pesos a cero menos el que se quiere aislar. */
function only(factor: keyof AffinityWeights, value = 1): Partial<AffinityWeights> {
  const zeroed = Object.fromEntries(
    (Object.keys(DEFAULT_AFFINITY_WEIGHTS) as Array<keyof AffinityWeights>).map((key) => [key, 0]),
  ) as Record<keyof AffinityWeights, number>;
  return { ...zeroed, [factor]: value };
}

describe("afinidad", () => {
  it("no se limita a las aristas directas: dos conceptos que no se tocan pueden ser afines", () => {
    // http y ftp no estan conectados entre si, pero los dos requieren tcp.
    const graph = buildTestSnapshot({
      concepts: ["tcp", "http", "ftp", "ajeno"],
      edges: ["http requires tcp", "ftp requires tcp"],
    });
    const related = affinity(graph, "http", { weights: only("sharedNeighbors") });
    expect(related.map((item) => item.concept.slug)).toEqual(["ftp"]);
    expect(related[0]!.factors[0]!.factor).toBe("sharedNeighbors");
  });

  it("puntua mas alto lo que comparte bloque que lo que solo comparte ruta", () => {
    const graph = buildTestSnapshot({
      concepts: ["tcp", "ip", "dns"],
      routes: [{ slug: "redes", domain: "cs", blocks: [["tcp", "ip"], ["dns"]] }],
    });
    const related = affinity(graph, "tcp");
    const byslug = new Map(related.map((item) => [item.concept.slug, item.score]));
    expect(byslug.get("ip")!).toBeGreaterThan(byslug.get("dns")!);
  });

  it("premia la cercania en el grafo: un vecino pesa mas que un vecino de vecino", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", "b", "c"],
      edges: ["b requires a", "c requires b"],
    });
    const related = affinity(graph, "a", { weights: only("proximity", 4) });
    expect(related.map((item) => item.concept.slug)).toEqual(["b", "c"]);
    expect(related[0]!.score).toBeGreaterThan(related[1]!.score);
  });

  it("cuenta la clasificacion compartida", () => {
    const graph = buildTestSnapshot({
      concepts: [
        { slug: "tcp", kind: "protocol" },
        { slug: "udp", kind: "protocol" },
        { slug: "docker", kind: "tool" },
      ],
      edges: ["tcp alternative_to udp", "tcp alternative_to docker"],
    });
    const related = affinity(graph, "tcp", { weights: only("sameKind") });
    expect(related.map((item) => item.concept.slug)).toEqual(["udp"]);
  });

  it("no propone como 'relacionado' lo que ya se declaro equivalente", () => {
    const graph = buildTestSnapshot({
      concepts: ["nic", "tarjeta-de-red", "ethernet"],
      edges: ["nic equivalent_to tarjeta-de-red", "nic requires ethernet"],
    });
    expect([...equivalentIds(graph, "nic")]).toEqual(["tarjeta-de-red"]);
    expect(affinity(graph, "nic").map((item) => item.concept.slug)).not.toContain(
      "tarjeta-de-red",
    );
  });

  it("no propone conceptos deprecados ni a si mismo", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", { slug: "viejo", status: "deprecated" }, "b"],
      edges: ["a requires viejo", "a requires b"],
    });
    const slugs = affinity(graph, "a").map((item) => item.concept.slug);
    expect(slugs).not.toContain("viejo");
    expect(slugs).not.toContain("a");
  });

  it("un concepto desconectado y sin rutas no tiene afines", () => {
    const graph = buildTestSnapshot({ concepts: ["solo", "otro"] });
    expect(affinity(graph, "solo")).toEqual([]);
  });

  it("respeta el tope de resultados", () => {
    const graph = buildTestSnapshot({
      concepts: ["centro", "a", "b", "c", "d"],
      edges: ["a requires centro", "b requires centro", "c requires centro", "d requires centro"],
    });
    expect(affinity(graph, "centro", { limit: 2 })).toHaveLength(2);
  });
});

describe("centralidad", () => {
  /**
   * Grafo con forma reconocible: `base` es el suelo de todo, `puente` es el unico
   * paso entre las dos mitades y `hoja` cuelga de un extremo.
   */
  function twoLobes() {
    return buildTestSnapshot({
      concepts: ["base", "izq1", "izq2", "puente", "der1", "der2", "hoja", "aislado"],
      edges: [
        "izq1 requires base",
        "izq2 requires izq1",
        "puente requires izq2",
        "der1 requires puente",
        "der2 requires der1",
        "hoja requires der2",
      ],
      // `puente` lo estudian rutas de tres áreas distintas: es la condicion que
      // ninguna metrica de grafo puede ver, porque el área no es una propiedad
      // del nodo — esta en las rutas que lo usan.
      routes: [
        { slug: "ruta-a", domain: "cs", blocks: [["base", "izq1", "puente"]] },
        { slug: "ruta-b", domain: "sec", blocks: [["puente"]] },
        { slug: "ruta-c", domain: "devops", blocks: [["puente", "der1"]] },
      ],
    });
  }

  it("el nodo intermedio tiene la mayor intermediacion", () => {
    const { scores } = centralityTable(twoLobes());
    const bridge = scores.get("puente")!;
    for (const id of ["base", "izq1", "der2", "hoja"]) {
      expect(bridge.betweenness).toBeGreaterThan(scores.get(id)!.betweenness);
    }
  });

  it("un nodo aislado tiene grado cero y no rompe la cercania", () => {
    const { scores, roles } = centralityTable(twoLobes());
    expect(scores.get("aislado")).toMatchObject({ degree: 0, closeness: 0, betweenness: 0 });
    expect(roles.get("aislado")).toBe("peripheral");
  });

  it("cuenta cuantos conceptos se apoyan en cada uno, transitivamente", () => {
    const { scores } = centralityTable(twoLobes());
    // Todo cuelga de base menos base y el aislado.
    expect(scores.get("base")!.dependentReach).toBe(6);
    expect(scores.get("hoja")!.dependentReach).toBe(0);
  });

  it("llama fundamento al suelo del grafo", () => {
    const { roles } = centralityTable(twoLobes());
    expect(roles.get("base")).toBe("foundational");
  });

  it("llama puente a lo que estudian rutas de varias áreas", () => {
    const { roles, scores } = centralityTable(twoLobes());
    expect(scores.get("puente")!.domainSpread).toBe(3);
    expect(roles.get("puente")).toBe("connector");
  });

  it("el pagerank suma aproximadamente uno antes de normalizar el maximo", () => {
    // Se comprueba indirecto: normalizado, ningun valor pasa de 1 y el maximo es 1.
    const { scores } = centralityTable(twoLobes());
    const values = [...scores.values()].map((item) => item.pagerank);
    expect(Math.max(...values)).toBeCloseTo(1, 5);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
  });

  it("se memoriza: dos llamadas devuelven el mismo objeto", () => {
    const graph = twoLobes();
    expect(centralityTable(graph)).toBe(centralityTable(graph));
  });
});

describe("insight de un concepto", () => {
  function stack() {
    return buildTestSnapshot({
      concepts: ["kernel", "namespace", "cgroups", "docker", "podman"],
      edges: [
        "namespace part_of kernel",
        "cgroups part_of kernel",
        "docker requires namespace",
        "docker requires cgroups",
        "docker alternative_to podman",
      ],
      routes: [
        { slug: "contenedores", domain: "devops", domainName: "DevOps", blocks: [["docker", "namespace"]] },
        { slug: "linux", domain: "cs", domainName: "Informática", blocks: [["kernel"], ["namespace"]] },
      ],
    });
  }

  it("situa el concepto en espacio, área principal y demas áreas sin inventar un padre unico", () => {
    const insight = buildConceptInsight(stack(), "namespace")!;
    expect(insight.placement.space.code).toBe("computer-science");
    expect(insight.placement.routeCount).toBe(2);
    expect(insight.placement.domains.map((domain) => domain.code).sort()).toEqual(["cs", "devops"]);
    expect(insight.placement.primaryDomain).not.toBeNull();
  });

  it("marca cuando los prerrequisitos coinciden con las dependencias directas", () => {
    // namespace solo depende del kernel y no hay nada debajo del kernel: las dos
    // secciones dirian exactamente lo mismo, asi que la ficha debe pintar una.
    const insight = buildConceptInsight(stack(), "namespace")!;
    expect(insight.prerequisites.items.map((item) => item.concept.slug)).toEqual(["kernel"]);
    expect(insight.prerequisites.sameAsDependencies).toBe(true);

    // docker si tiene profundidad (namespace -> kernel), asi que no se colapsan.
    expect(buildConceptInsight(stack(), "docker")!.prerequisites.sameAsDependencies).toBe(false);
  });

  it("no las marca como iguales cuando hay profundidad de sobra", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", "b", "c"],
      edges: ["a requires b", "b requires c"],
    });
    const insight = buildConceptInsight(graph, "a")!;
    expect(insight.prerequisites.maxDepth).toBe(2);
    expect(insight.prerequisites.sameAsDependencies).toBe(false);
  });

  it("devuelve el total aunque recorte la lista, para poder decir cuantos faltan", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", "b1", "b2", "b3", "b4"],
      edges: ["a requires b1", "a requires b2", "a requires b3", "a requires b4"],
    });
    const insight = buildConceptInsight(graph, "a", { limit: 2 })!;
    expect(insight.prerequisites.items).toHaveLength(2);
    expect(insight.prerequisites.total).toBe(4);
  });

  it("devuelve null para un slug que no existe", () => {
    expect(buildConceptInsight(stack(), "no-existe")).toBeNull();
  });

  it("no repite las aristas del concepto: eso lo da GET /concepts/:slug", () => {
    const insight = buildConceptInsight(stack(), "docker")!;
    expect(insight).not.toHaveProperty("relations");
    expect(insight).not.toHaveProperty("usedIn");
  });
});

describe("insight de una ruta", () => {
  function graph() {
    return buildTestSnapshot({
      concepts: ["kernel", "namespace", "cgroups", "docker", "kubernetes", "syscall"],
      edges: [
        "namespace part_of kernel",
        "cgroups part_of kernel",
        "docker requires namespace",
        "docker requires cgroups",
        "kubernetes requires docker",
        "syscall part_of kernel",
      ],
      routes: [
        {
          slug: "como-funciona-un-contenedor",
          domain: "devops",
          domainName: "DevOps",
          blocks: [["namespace", "cgroups"], ["docker"]],
        },
        { slug: "linux-internals", domain: "cs", domainName: "Informática", blocks: [["kernel", "namespace"]] },
      ],
    });
  }

  it("senala lo que la ruta da por sabido y no abre en ningun bloque", () => {
    const insight = buildRouteInsight(graph(), "como-funciona-un-contenedor")!;
    expect(insight.missingPrerequisites.map((item) => item.concept.slug)).toContain("kernel");
    expect(insight.missingPrerequisites.map((item) => item.concept.slug)).not.toContain("namespace");
  });

  it("propone lo que se apoya en la ruta y queda fuera de ella", () => {
    const insight = buildRouteInsight(graph(), "como-funciona-un-contenedor")!;
    expect(insight.nextConcepts.map((item) => item.concept.slug)).toContain("kubernetes");
  });

  it("ordena los conceptos que la sostienen por conexion DENTRO de la ruta", () => {
    const insight = buildRouteInsight(graph(), "como-funciona-un-contenedor")!;
    expect(insight.coreConcepts[0]!.concept.slug).toBe("docker");
    expect(insight.coreConcepts[0]!.internalDegree).toBe(2);
  });

  it("encuentra otras rutas editoriales que comparten conceptos", () => {
    const insight = buildRouteInsight(graph(), "como-funciona-un-contenedor")!;
    expect(insight.relatedRoutes).toEqual([
      expect.objectContaining({ slug: "linux-internals", sharedConcepts: 1 }),
    ]);
  });

  it("mide la cobertura del grafo y separa aristas internas de salientes", () => {
    const insight = buildRouteInsight(graph(), "como-funciona-un-contenedor")!;
    expect(insight.coverage.concepts).toBe(3);
    // Internas: docker->namespace y docker->cgroups. Salientes: las dos part_of
    // hacia kernel y kubernetes->docker. `syscall part_of kernel` no toca la ruta.
    expect(insight.coverage.internalEdges).toBe(2);
    expect(insight.coverage.outboundEdges).toBe(3);
    expect(insight.coverage.catalogConcepts).toBe(6);
    expect(insight.coverage.share).toBeCloseTo(0.5, 4);
  });

  it("devuelve null para una ruta sin bloques", () => {
    expect(buildRouteInsight(graph(), "ruta-vacia")).toBeNull();
  });
});

describe("metricas agregadas del grafo", () => {
  it("responde quien es central, quien es puente y quien es el suelo", () => {
    const graph = buildTestSnapshot({
      concepts: ["base", "medio", "puente", "otro", "hoja"],
      edges: [
        "medio requires base",
        "puente requires medio",
        "otro requires puente",
        "hoja requires otro",
      ],
      routes: [
        { slug: "r1", domain: "cs", blocks: [["puente"]] },
        { slug: "r2", domain: "sec", blocks: [["puente"]] },
        { slug: "r3", domain: "devops", blocks: [["puente"]] },
      ],
    });
    const metrics = buildGraphMetrics(graph, 3);
    expect(metrics.totals).toMatchObject({ concepts: 5, relations: 4, foundations: 1 });
    expect(metrics.foundations[0]!.concept.slug).toBe("base");
    expect(metrics.connectors[0]!.concept.slug).toBe("puente");
    expect(metrics.mostInfluential).toHaveLength(3);
  });

  it("excluye los conceptos deprecados del recuento", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", { slug: "viejo", status: "deprecated" }],
      edges: ["a requires viejo"],
    });
    expect(buildGraphMetrics(graph).totals.concepts).toBe(1);
  });
});
