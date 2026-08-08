/**
 * El mini-grafo de una ficha.
 *
 * Lo que se protege es el enfoque, no el dibujo: pocos vecinos, lo que sobra
 * CONTADO y no escondido, y una salida explicita al mapa completo ya enfocado en
 * este concepto. Si eso se pierde, el componente vuelve a ser una nube de nodos y
 * deja de tener sentido tenerlo en la pagina que mas se lee.
 */
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { NeighborhoodView, RelationType } from "../src/api/types.js";
import { ConceptNeighborhood } from "../src/components/ConceptNeighborhood.js";
import { buildRelationStyles } from "../src/relationStyle.js";

function type(overrides: Partial<RelationType> & { code: string }): RelationType {
  return {
    id: overrides.code,
    label: overrides.code,
    inverseCode: null,
    isSymmetric: false,
    isTransitive: false,
    allowCycles: false,
    cardinality: "many-to-many",
    group: "other",
    direction: "neutral",
    weight: 0.5,
    inDependencies: false,
    inLearning: false,
    inSimilarity: true,
    displayPriority: 50,
    ...overrides,
  } as RelationType;
}

const styles = buildRelationStyles([
  type({ code: "requires", label: "Requiere", group: "dependency", direction: "forward", inDependencies: true, inLearning: true, displayPriority: 10 }),
  type({ code: "alternative_to", label: "Es alternativa a", group: "comparison", direction: "peer", isSymmetric: true, allowCycles: true, displayPriority: 60 }),
]);

const view: NeighborhoodView = {
  nodes: [
    { slug: "docker", name: "Docker", kind: "tool", status: "published", degree: 7, hop: 0 },
    { slug: "kernel", name: "Kernel", kind: null, status: "published", degree: 12, hop: 1 },
    { slug: "podman", name: "Podman", kind: "tool", status: "published", degree: 3, hop: 1 },
  ],
  edges: [
    { id: "e1", sourceSlug: "docker", targetSlug: "kernel", type: "requires", label: "Requiere", emphasis: "primary" },
    { id: "e2", sourceSlug: "docker", targetSlug: "podman", type: "alternative_to", label: "Es alternativa a", emphasis: "secondary" },
  ],
  totalNeighbors: 6,
  hiddenNeighbors: 4,
};

describe("ConceptNeighborhood", () => {
  it("dibuja el concepto central y sus vecinos con enlace a cada ficha", () => {
    render(
      <ConceptNeighborhood
        centerSlug="docker"
        centerName="Docker"
        view={view}
        styles={styles}
        perspective="all"
        onPerspectiveChange={() => {}}
      />,
    );
    // Cada vecino sale dos veces: como etiqueta visible y como <title> del enlace,
    // que es lo que lo hace accesible al pasar el cursor y a un lector de pantalla.
    expect(screen.getAllByText("Kernel")).toHaveLength(2);
    expect(screen.getAllByText("Podman")).toHaveLength(2);
    const links = screen.getAllByRole("link");
    expect(links.some((link) => link.getAttribute("href") === "/conceptos/kernel")).toBe(true);
  });

  it("cuenta los vecinos que deja fuera en vez de esconderlos", () => {
    render(
      <ConceptNeighborhood
        centerSlug="docker"
        centerName="Docker"
        view={view}
        styles={styles}
        perspective="all"
        onPerspectiveChange={() => {}}
      />,
    );
    expect(screen.getByText("y 4 vecinos mas en el mapa")).toBeInTheDocument();
  });

  it("manda al mapa completo ya enfocado en este concepto y con la perspectiva puesta", () => {
    render(
      <ConceptNeighborhood
        centerSlug="docker"
        centerName="Docker"
        view={view}
        styles={styles}
        perspective="dependencies"
        onPerspectiveChange={() => {}}
      />,
    );
    expect(screen.getByRole("link", { name: /Abrir el mapa completo/ })).toHaveAttribute(
      "href",
      "/mapa?concepto=docker&perspectiva=dependencies",
    );
  });

  it("distingue el trazo de lo que ordena el conocimiento de lo que solo lo matiza", () => {
    const { container } = render(
      <ConceptNeighborhood
        centerSlug="docker"
        centerName="Docker"
        view={view}
        styles={styles}
        perspective="all"
        onPerspectiveChange={() => {}}
      />,
    );
    expect(container.querySelectorAll(".mini-graph-edge.is-primary")).toHaveLength(1);
    expect(container.querySelectorAll(".mini-graph-edge.is-secondary")).toHaveLength(1);
  });

  it("cambiar de perspectiva avisa a la vista, que es quien vuelve a pedir el analisis", async () => {
    const onPerspectiveChange = vi.fn();
    render(
      <ConceptNeighborhood
        centerSlug="docker"
        centerName="Docker"
        view={view}
        styles={styles}
        perspective="all"
        onPerspectiveChange={onPerspectiveChange}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Dependencias" }));
    expect(onPerspectiveChange).toHaveBeenCalledWith("dependencies");
  });

  it("no dibuja un lienzo vacio cuando la perspectiva deja al concepto sin vecinos", () => {
    render(
      <ConceptNeighborhood
        centerSlug="docker"
        centerName="Docker"
        view={{ nodes: [view.nodes[0]!], edges: [], totalNeighbors: 0, hiddenNeighbors: 0 }}
        styles={styles}
        perspective="comparisons"
        onPerspectiveChange={() => {}}
      />,
    );
    expect(screen.getByText(/no tiene vecinos en esta perspectiva/)).toBeInTheDocument();
  });
});
