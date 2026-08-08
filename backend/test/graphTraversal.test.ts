/**
 * Recorridos del grafo. Sin base de datos: snapshots de cinco lineas y resultados
 * verificables a ojo.
 *
 * Lo que se fija aqui es lo que puede romperse en silencio:
 *
 *  1. **La inversion de direccion.** Solo se materializa una direccion de cada par
 *     de tipos, asi que "kernel hosts docker" tiene que colocar al kernel DEBAJO
 *     igual que lo haria "docker runs_on kernel". Si esto se rompe, los
 *     prerrequisitos salen del reves y la ficha sigue pareciendo correcta.
 *  2. **Los ciclos.** Ningun tipo admite ciclos dentro de si mismo, pero una lente
 *     mezcla varios y ahi si los hay. Todo recorrido tiene que terminar.
 *  3. **La separacion de lentes.** "Sucede a" ordena el aprendizaje y no es una
 *     dependencia tecnica. Si las dos lentes devuelven lo mismo, la ficha tendra
 *     dos secciones identicas.
 */
import { describe, expect, it } from "vitest";
import {
  DEFAULT_MAX_DEPTH,
  dependencyTree,
  findPaths,
  foundationDistance,
  foundationIds,
  neighborhood,
  orientedLinks,
  perspectiveTypes,
  reach,
  undirectedNeighbors,
} from "../src/graph/traversal.js";
import { buildTestSnapshot, slugsOf } from "./helpers/graphFixture.js";

/**
 * La pila de ejemplo del encargo: Docker se apoya en el kernel a traves de
 * namespaces y procesos. Se escribe mezclando `requires`, `part_of` y `hosts` para
 * que la orientacion tenga que resolverse de las tres formas posibles.
 */
function linuxStack() {
  return buildTestSnapshot({
    concepts: ["kernel", "process", "namespace", "cgroups", "docker", "podman", "syscall"],
    edges: [
      "process requires kernel",
      "namespace part_of kernel",
      "cgroups part_of kernel",
      "docker requires namespace",
      "docker requires cgroups",
      "kernel hosts docker", // backward: dice lo mismo que "docker runs_on kernel"
      "podman requires namespace",
      "docker alternative_to podman",
      "syscall part_of kernel",
    ],
  });
}

describe("orientacion de las aristas", () => {
  it("pone el destino debajo en un tipo forward", () => {
    const graph = linuxStack();
    const down = orientedLinks(graph, "process", "dependencies", "down");
    expect(down.map((link) => link.conceptId)).toEqual(["kernel"]);
  });

  it("pone el ORIGEN debajo en un tipo backward, no el destino", () => {
    const graph = linuxStack();
    // "kernel hosts docker": el kernel es el origen y es el que esta debajo.
    const down = orientedLinks(graph, "docker", "dependencies", "down");
    expect(down.map((link) => link.conceptId)).toContain("kernel");

    const up = orientedLinks(graph, "kernel", "dependencies", "up");
    expect(up.map((link) => link.conceptId)).toContain("docker");
  });

  it("deja fuera los tipos peer: una comparacion no coloca a nadie debajo", () => {
    const graph = linuxStack();
    const down = orientedLinks(graph, "docker", "similarity", "down");
    expect(down.map((link) => link.conceptId)).not.toContain("podman");
    // Pero si son vecinos sin orientar, que es lo que mide la afinidad.
    expect([...undirectedNeighbors(graph, "docker", "similarity")]).toContain("podman");
  });
});

describe("prerrequisitos (que necesitas saber antes)", () => {
  it("devuelve las dependencias directas a profundidad 1", () => {
    const graph = linuxStack();
    const items = reach(graph, "docker", "learning", "down", { maxDepth: 1 });
    expect(slugsOf(items).sort()).toEqual(["cgroups", "kernel", "namespace"]);
    expect(items.every((item) => item.depth === 1)).toBe(true);
  });

  it("recorre mas de un nivel y anota la profundidad de cada uno", () => {
    const graph = linuxStack();
    const items = reach(graph, "docker", "learning", "down", { maxDepth: 3 });
    const byDepth = new Map(items.map((item) => [item.concept.slug, item.depth]));
    expect(byDepth.get("namespace")).toBe(1);
    // namespace part_of kernel, pero el kernel ya sale a 1 por "hosts": una vez
    // encontrado no se vuelve a anadir a mas profundidad.
    expect(byDepth.get("kernel")).toBe(1);
  });

  it("respeta el tope de profundidad", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", "b", "c", "d", "e"],
      edges: ["a requires b", "b requires c", "c requires d", "d requires e"],
    });
    expect(slugsOf(reach(graph, "a", "learning", "down", { maxDepth: 1 }))).toEqual(["b"]);
    expect(slugsOf(reach(graph, "a", "learning", "down", { maxDepth: 2 })).sort()).toEqual(["b", "c"]);
    expect(reach(graph, "a", "learning", "down", { maxDepth: 3 })).toHaveLength(3);
    // El tope por defecto es 3: sin pedirlo, "e" no aparece.
    expect(DEFAULT_MAX_DEPTH).toBe(3);
    expect(slugsOf(reach(graph, "a", "learning", "down"))).not.toContain("e");
  });

  it("respeta el tope de resultados quedandose con lo mas cercano", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", "b1", "b2", "b3", "c"],
      edges: ["a requires b1", "a requires b2", "a requires b3", "b1 requires c"],
    });
    const items = reach(graph, "a", "learning", "down", { limit: 2 });
    expect(items).toHaveLength(2);
    expect(items.every((item) => item.depth === 1)).toBe(true);
  });

  it("termina en un ciclo entre tipos distintos", () => {
    // Ningun tipo admite ciclos dentro de si mismo, pero la lente mezcla dos y
    // aqui el ciclo existe: a -> b -> a.
    const graph = buildTestSnapshot({
      concepts: ["a", "b"],
      edges: ["a requires b", "b part_of a"],
    });
    const items = reach(graph, "a", "learning", "down", { maxDepth: 6 });
    expect(slugsOf(items)).toEqual(["b"]);
  });

  it("no propone un concepto deprecado, pero sigue recorriendo a traves de el", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", { slug: "viejo", status: "deprecated" }, "base"],
      edges: ["a requires viejo", "viejo requires base"],
    });
    const items = reach(graph, "a", "learning", "down", { maxDepth: 2 });
    expect(slugsOf(items)).toEqual(["base"]);
  });

  it("devuelve vacio para un concepto desconectado", () => {
    const graph = buildTestSnapshot({ concepts: ["solo", "otro"], edges: [] });
    expect(reach(graph, "solo", "learning", "down")).toEqual([]);
    expect(reach(graph, "solo", "learning", "up")).toEqual([]);
  });
});

describe("dependientes (que puedes aprender despues)", () => {
  it("es la vista inversa exacta de los prerrequisitos", () => {
    const graph = linuxStack();
    const dependents = reach(graph, "kernel", "learning", "up", { maxDepth: 3, limit: 50 });
    expect(slugsOf(dependents)).toContain("docker");
    expect(slugsOf(dependents)).toContain("process");

    // Y al revés: si docker esta encima del kernel, el kernel esta debajo de docker.
    const prerequisites = reach(graph, "docker", "learning", "down", { maxDepth: 3, limit: 50 });
    expect(slugsOf(prerequisites)).toContain("kernel");
  });

  it("encadena la progresion del ejemplo: kernel -> process/namespace -> docker", () => {
    const graph = buildTestSnapshot({
      concepts: ["kernel", "process", "namespace", "docker"],
      edges: ["process requires kernel", "namespace requires process", "docker requires namespace"],
    });
    const items = reach(graph, "kernel", "learning", "up", { maxDepth: 3, limit: 50 });
    expect(items.map((item) => [item.concept.slug, item.depth])).toEqual([
      ["process", 1],
      ["namespace", 2],
      ["docker", 3],
    ]);
  });
});

describe("dependencias tecnicas frente a prerrequisitos pedagogicos", () => {
  it("no son la misma lente: 'sucede a' ordena el aprendizaje y no es dependencia", () => {
    const graph = buildTestSnapshot({
      concepts: ["http2", "http11", "tcp"],
      edges: ["http2 succeeds http11", "http2 requires tcp"],
    });
    const learning = slugsOf(reach(graph, "http2", "learning", "down", { limit: 50 })).sort();
    const technical = orientedLinks(graph, "http2", "dependencies", "down").map((l) => l.conceptId);
    expect(learning).toEqual(["http11", "tcp"]);
    expect(technical).toEqual(["tcp"]);
  });

  it("el arbol de dependencias no repite un concepto compartido", () => {
    const graph = linuxStack();
    const tree = dependencyTree(graph, "docker", { maxDepth: 3 });
    const flat: string[] = [];
    const walk = (nodes: ReturnType<typeof dependencyTree>) => {
      for (const node of nodes) {
        flat.push(node.concept.slug);
        walk(node.children);
      }
    };
    walk(tree);
    expect(flat.length).toBe(new Set(flat).size);
    expect(flat).toContain("namespace");
    expect(flat).toContain("cgroups");
  });

  it("el arbol tolera un ciclo sin desbordarse", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", "b", "c"],
      edges: ["a requires b", "b requires c", "c part_of a"],
    });
    const tree = dependencyTree(graph, "a", { maxDepth: 4 });
    expect(tree.map((node) => node.concept.slug)).toEqual(["b"]);
    expect(tree[0]!.children.map((node) => node.concept.slug)).toEqual(["c"]);
  });
});

describe("distancia al fundamento", () => {
  it("un concepto del que cuelga algo y que no depende de nada es fundamento", () => {
    const graph = linuxStack();
    expect([...foundationIds(graph)]).toEqual(["kernel"]);
    expect(foundationDistance(graph, "kernel")).toMatchObject({ level: 0, isFoundation: true });
  });

  it("cuenta los saltos minimos hasta el fundamento mas cercano", () => {
    const graph = buildTestSnapshot({
      concepts: ["kernel", "process", "namespace", "docker"],
      edges: ["process requires kernel", "namespace requires process", "docker requires namespace"],
    });
    expect(foundationDistance(graph, "docker").level).toBe(3);
    expect(foundationDistance(graph, "namespace").level).toBe(2);
    expect(foundationDistance(graph, "process").level).toBe(1);
    expect(foundationDistance(graph, "docker").nearest?.slug).toBe("kernel");
  });

  it("toma el camino mas corto cuando hay dos", () => {
    const graph = buildTestSnapshot({
      concepts: ["base", "medio", "arriba"],
      edges: ["arriba requires base", "arriba requires medio", "medio requires base"],
    });
    expect(foundationDistance(graph, "arriba").level).toBe(1);
  });

  it("un concepto aislado no es fundamento y no tiene distancia", () => {
    const graph = buildTestSnapshot({ concepts: ["suelto"], edges: [] });
    expect([...foundationIds(graph)]).toEqual([]);
    expect(foundationDistance(graph, "suelto")).toMatchObject({
      level: null,
      isFoundation: false,
      nearest: null,
    });
  });

  it("no se cuelga si la rama tiene un ciclo y no llega a ningun suelo", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", "b"],
      edges: ["a requires b", "b part_of a"],
    });
    expect(foundationDistance(graph, "a").level).toBeNull();
  });
});

describe("caminos derivados", () => {
  it("encuentra varios recorridos y pone el mas corto primero", () => {
    const graph = buildTestSnapshot({
      concepts: ["kernel", "process", "namespace", "cgroups", "docker"],
      edges: [
        "process requires kernel",
        "namespace requires process",
        "docker requires namespace",
        "cgroups requires kernel",
        "docker requires cgroups",
      ],
    });
    const paths = findPaths(graph, "kernel", "docker", { maxDepth: 5, maxPaths: 5 });
    expect(paths.length).toBeGreaterThan(1);
    expect(paths[0]!.length).toBeLessThanOrEqual(paths[1]!.length);
    expect(paths[0]!.concepts.map((concept) => concept.slug)).toEqual([
      "kernel",
      "cgroups",
      "docker",
    ]);
    // Todos empiezan y acaban donde se pidio.
    for (const path of paths) {
      expect(path.concepts[0]!.slug).toBe("kernel");
      expect(path.concepts.at(-1)!.slug).toBe("docker");
    }
  });

  it("respeta el tope de alternativas y el de profundidad", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", "m1", "m2", "m3", "z"],
      edges: [
        "m1 requires a", "m2 requires a", "m3 requires a",
        "z requires m1", "z requires m2", "z requires m3",
      ],
    });
    expect(findPaths(graph, "a", "z", { maxPaths: 2 })).toHaveLength(2);
    expect(findPaths(graph, "a", "z", { maxDepth: 1 })).toEqual([]);
  });

  it("no devuelve caminos que repitan un concepto", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", "b", "c"],
      edges: ["b requires a", "c requires b", "a part_of c"],
    });
    for (const path of findPaths(graph, "a", "c", { maxDepth: 6, maxPaths: 10 })) {
      const slugs = path.concepts.map((concept) => concept.slug);
      expect(slugs.length).toBe(new Set(slugs).size);
    }
  });

  it("devuelve vacio entre dos componentes desconectadas", () => {
    const graph = buildTestSnapshot({
      concepts: ["a", "b", "x", "y"],
      edges: ["b requires a", "y requires x"],
    });
    expect(findPaths(graph, "a", "y")).toEqual([]);
  });
});

describe("perspectivas", () => {
  it("cada perspectiva selecciona su familia de tipos", () => {
    const graph = linuxStack();
    expect([...perspectiveTypes(graph, "comparisons")].sort()).toEqual([
      "alternative_to",
      "equivalent_to",
    ]);
    expect([...perspectiveTypes(graph, "architecture")].sort()).toEqual(["part_of"]);
    expect(perspectiveTypes(graph, "dependencies").has("succeeds")).toBe(false);
    expect(perspectiveTypes(graph, "learning").has("succeeds")).toBe(true);
    expect(perspectiveTypes(graph, "all").size).toBe(graph.types.size);
  });

  it("el mini-grafo solo dibuja aristas de la perspectiva pedida", () => {
    const graph = linuxStack();
    const view = neighborhood(graph, "docker", { perspective: "comparisons" });
    expect(view.edges.every((edge) => edge.type === "alternative_to")).toBe(true);
    expect(view.nodes.map((node) => node.slug).sort()).toEqual(["docker", "podman"]);
  });
});

describe("mini-grafo contextual", () => {
  it("acota los vecinos y cuenta los que deja fuera en vez de esconderlos", () => {
    const graph = buildTestSnapshot({
      concepts: ["centro", "v1", "v2", "v3", "v4", "v5"],
      edges: [
        "v1 requires centro", "v2 requires centro", "v3 requires centro",
        "v4 requires centro", "v5 requires centro",
      ],
    });
    const view = neighborhood(graph, "centro", { maxNeighbors: 2 });
    expect(view.nodes.filter((node) => node.hop === 1)).toHaveLength(2);
    expect(view.totalNeighbors).toBe(5);
    expect(view.hiddenNeighbors).toBe(3);
  });

  it("prefiere variedad de tipos antes que los vecinos mas conectados", () => {
    const graph = buildTestSnapshot({
      concepts: ["centro", "fuerte1", "fuerte2", "raro", "extra1", "extra2"],
      edges: [
        "centro requires fuerte1", "centro requires fuerte2",
        "centro alternative_to raro",
        "fuerte1 requires extra1", "fuerte1 requires extra2",
        "fuerte2 requires extra1",
      ],
    });
    const view = neighborhood(graph, "centro", { maxNeighbors: 2 });
    expect(view.nodes.map((node) => node.slug)).toContain("raro");
  });

  it("marca las aristas que ordenan el conocimiento frente a las que solo matizan", () => {
    const graph = linuxStack();
    const view = neighborhood(graph, "docker");
    const byType = new Map(view.edges.map((edge) => [edge.type, edge.emphasis]));
    expect(byType.get("requires")).toBe("primary");
    expect(byType.get("alternative_to")).toBe("secondary");
  });

  it("incluye el concepto central a salto 0", () => {
    const graph = linuxStack();
    const view = neighborhood(graph, "docker");
    expect(view.nodes.find((node) => node.hop === 0)?.slug).toBe("docker");
  });
});
