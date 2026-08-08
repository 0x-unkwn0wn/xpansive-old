/**
 * El hero de la portada dibuja datos reales, asi que lo que hay que proteger no
 * son sus pixeles sino sus DECISIONES: a quien pone en el centro, a quien elige
 * de vecino y como se comporta con un catalogo que todavia no tiene aristas.
 *
 * La geometria (las cinco posiciones) es una constante y no se prueba aqui. Lo
 * unico geometrico que si se comprueba es que la etiqueta de un radio superior
 * salga por encima de su punto: es la unica regla de colocacion que depende del
 * dato y no de la constante, y sin ella el trazo cruza el texto.
 */
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GraphHero } from "../src/components/GraphHero.js";
import type { Graph, GraphNode, RelationType } from "../src/api/types.js";

function node(slug: string, degree: number, status: GraphNode["status"] = "published"): GraphNode {
  return { id: slug, slug, name: slug.toUpperCase(), kind: null, status, degree };
}

function relationType(code: string, extra: Partial<RelationType> = {}): RelationType {
  return {
    code,
    label: code,
    allowCycles: false,
    cardinality: "many-to-many",
    isSymmetric: false,
    inverseCode: null,
    ...extra,
  } as RelationType;
}

const TYPES = [relationType("requires"), relationType("uses"), relationType("part_of")];

describe("GraphHero", () => {
  it("pone en el centro el concepto mas conectado, no el primero del catalogo", () => {
    const graph: Graph = {
      nodes: [node("http", 1), node("tcp", 9), node("ip", 2)],
      edges: [
        { id: "e1", source: "http", target: "tcp", type: "requires", label: "requiere" },
        { id: "e2", source: "tcp", target: "ip", type: "uses", label: "utiliza" },
      ],
    };

    const { container } = render(<GraphHero graph={graph} relationTypes={TYPES} />);

    expect(container.querySelector(".graph-hero-center text")).toHaveTextContent("TCP");
    expect(container.querySelectorAll(".graph-hero-spoke")).toHaveLength(2);
  });

  it("reserva un radio por tipo distinto antes de repetir tipo", () => {
    // "tcp" tiene tres aristas "requires" con vecinos muy conectados y una sola
    // "uses" con un vecino de grado 1. Ordenar solo por grado dejaria fuera el
    // segundo tipo, y con el la mitad del vocabulario que la figura ensena.
    const graph: Graph = {
      nodes: [
        node("tcp", 9), node("a", 8), node("b", 7), node("c", 6), node("z", 1),
      ],
      edges: [
        { id: "e1", source: "tcp", target: "a", type: "requires", label: "requiere" },
        { id: "e2", source: "tcp", target: "b", type: "requires", label: "requiere" },
        { id: "e3", source: "tcp", target: "c", type: "requires", label: "requiere" },
        { id: "e4", source: "tcp", target: "z", type: "uses", label: "utiliza" },
      ],
    };

    render(<GraphHero graph={graph} relationTypes={TYPES} />);

    // La leyenda solo lista los tipos que de verdad se han dibujado.
    expect(screen.getByRole("list")).toHaveTextContent("requires");
    expect(screen.getByRole("list")).toHaveTextContent("uses");
  });

  it("no dibuja nada si el catalogo todavia no tiene aristas", () => {
    const graph: Graph = { nodes: [node("tcp", 0)], edges: [] };
    const { container } = render(<GraphHero graph={graph} relationTypes={TYPES} />);
    expect(container.querySelector(".graph-hero")).toBeNull();
  });

  it("ignora los conceptos deprecados al elegir el centro", () => {
    const graph: Graph = {
      nodes: [node("viejo", 20, "deprecated"), node("tcp", 3), node("ip", 1)],
      edges: [{ id: "e1", source: "tcp", target: "ip", type: "requires", label: "requiere" }],
    };

    const { container } = render(<GraphHero graph={graph} relationTypes={TYPES} />);

    expect(container.querySelector(".graph-hero-center text")).toHaveTextContent("TCP");
  });

  it("sube la etiqueta por encima del punto en los radios superiores", () => {
    const graph: Graph = {
      nodes: [node("tcp", 9), node("a", 8), node("b", 7)],
      edges: [
        { id: "e1", source: "tcp", target: "a", type: "requires", label: "requiere" },
        { id: "e2", source: "tcp", target: "b", type: "uses", label: "utiliza" },
      ],
    };

    const { container } = render(<GraphHero graph={graph} relationTypes={TYPES} />);
    const spokes = [...container.querySelectorAll(".graph-hero-spoke")];

    // Los dos primeros huecos estan arriba (y = 68) y el centro en y = 200.
    for (const spoke of spokes) {
      const dotY = Number(spoke.querySelector("circle")?.getAttribute("cy"));
      const labelY = Number(spoke.querySelector("text")?.getAttribute("y"));
      expect(dotY).toBeLessThan(200);
      expect(labelY).toBeLessThan(dotY);
    }
  });
});
