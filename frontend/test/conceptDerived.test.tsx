/**
 * Las secciones derivadas de una ficha.
 *
 * El test que de verdad importa aqui es el de la NO duplicacion: cuando los
 * prerrequisitos y las dependencias directas dicen lo mismo, la ficha tiene que
 * pintar uno solo. Es la diferencia entre una ficha y un panel de control, y es
 * facil de romper sin que nada falle — simplemente aparecen dos bloques iguales con
 * titulos distintos y todo sigue "funcionando".
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import type { ConceptInsight, RelationType } from "../src/api/types.js";
import { ConceptDerived, ConceptSignals } from "../src/components/ConceptDerived.js";
import { I18nProvider } from "../src/i18n.js";
import { buildRelationStyles } from "../src/relationStyle.js";

const styles = buildRelationStyles([
  {
    id: "requires",
    code: "requires",
    label: "Requiere",
    inverseCode: null,
    isSymmetric: false,
    isTransitive: true,
    allowCycles: false,
    cardinality: "many-to-many",
    group: "dependency",
    direction: "forward",
    weight: 1,
    inDependencies: true,
    inLearning: true,
    inSimilarity: true,
    displayPriority: 10,
  } satisfies RelationType,
]);

function ref(slug: string) {
  return {
    id: slug,
    slug,
    name: slug.toUpperCase(),
    kind: null,
    status: "published" as const,
  };
}

function insight(overrides: Partial<ConceptInsight> = {}): ConceptInsight {
  return {
    revision: "r1",
    concept: ref("docker"),
    placement: {
      space: { code: "computer-science", name: "Computer Science" },
      primaryDomain: { code: "devops", name: "DevOps", routeCount: 2 },
      domains: [
        { code: "devops", name: "DevOps", routeCount: 2, blockCount: 3 },
        { code: "cs", name: "Informática", routeCount: 1, blockCount: 1 },
      ],
      routeCount: 3,
      blockCount: 4,
      publishedRouteCount: 2,
    },
    foundation: { level: 3, isFoundation: false, nearest: ref("kernel"), reachable: 1 },
    structure: {
      role: "connector",
      degree: 8,
      dependentReach: 5,
      betweenness: 0.4,
      closeness: 2.1,
      pagerank: 0.6,
      domainSpread: 2,
      rank: 4,
      totalConcepts: 195,
    },
    prerequisites: {
      items: [{ concept: ref("kernel"), depth: 1, via: ["requires"], weight: 1 }],
      total: 1,
      maxDepth: 1,
      sameAsDependencies: true,
    },
    dependencies: {
      tree: [{ concept: ref("kernel"), via: "requires", children: [] }],
      directCount: 1,
      totalCount: 1,
    },
    dependents: { items: [], total: 0, directCount: 0 },
    related: [],
    equivalents: [],
    neighborhood: { nodes: [], edges: [], totalNeighbors: 0, hiddenNeighbors: 0 },
    ...overrides,
  };
}

describe("ConceptDerived", () => {
  it("pinta un solo bloque cuando prerrequisitos y dependencias coinciden", () => {
    render(<ConceptDerived insight={insight()} styles={styles} />);
    expect(screen.getByText("Antes de aprender esto")).toBeInTheDocument();
    expect(screen.queryByText("Depende de")).not.toBeInTheDocument();
  });

  it("pinta los dos cuando de verdad dicen cosas distintas", () => {
    render(
      <ConceptDerived
        insight={insight({
          prerequisites: {
            items: [
              { concept: ref("namespace"), depth: 1, via: ["requires"], weight: 1 },
              { concept: ref("kernel"), depth: 2, via: ["requires"], weight: 0.9 },
            ],
            total: 2,
            maxDepth: 2,
            sameAsDependencies: false,
          },
        })}
        styles={styles}
      />,
    );
    expect(screen.getByText("Antes de aprender esto")).toBeInTheDocument();
    expect(screen.getByText("Depende de")).toBeInTheDocument();
  });

  it("agrupa los prerrequisitos por profundidad y explica por que lo son", () => {
    const { container } = render(
      <ConceptDerived
        insight={insight({
          prerequisites: {
            items: [
              { concept: ref("namespace"), depth: 1, via: ["requires"], weight: 1 },
              { concept: ref("kernel"), depth: 2, via: ["requires"], weight: 0.9 },
            ],
            total: 5,
            maxDepth: 2,
            sameAsDependencies: false,
          },
        })}
        styles={styles}
      />,
    );
    /*
     * La marca de salto lleva el numero y la unidad en spans distintos, porque se
     * componen distinto: la magnitud pesa y la unidad solo la nombra. Se comprueba
     * sobre el texto ya normalizado del conjunto —que es lo que acaba leyendo una
     * persona— y no con `getByText`, que solo mira los hijos de texto directos.
     */
    const marks = [...container.querySelectorAll(".derived-depth")].map((mark) =>
      mark.textContent?.replace(/\s+/g, " ").trim(),
    );
    expect(marks).toEqual(["1 salto", "2 saltos"]);
    // El tipo por el que se llego, en palabras y no en codigo.
    expect(screen.getAllByText(/por requiere/)).not.toHaveLength(0);
    // Y cuantos quedaron fuera del tope, en vez de esconderlos.
    expect(screen.getByText("y 3 mas")).toBeInTheDocument();
  });

  it("no pinta nada si el grafo no tiene nada que anadir", () => {
    const { container } = render(
      <ConceptDerived
        insight={insight({
          prerequisites: { items: [], total: 0, maxDepth: 0, sameAsDependencies: false },
          dependencies: { tree: [], directCount: 0, totalCount: 0 },
        })}
        styles={styles}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("lista los afines con el motivo, sin porcentaje", () => {
    render(
      <ConceptDerived
        insight={insight({
          related: [
            {
              concept: ref("podman"),
              score: 7.25,
              factors: [
                { factor: "sharedNeighbors", score: 2.5 },
                { factor: "sameKind", score: 0.5 },
              ],
            },
          ],
        })}
        styles={styles}
      />,
    );
    expect(screen.getByText("PODMAN")).toBeInTheDocument();
    expect(screen.getByText("vecinos en comun · misma clasificacion")).toBeInTheDocument();
    expect(screen.queryByText(/7[.,]25/)).not.toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
  });
});

describe("ConceptSignals", () => {
  it("situa el concepto por espacio y área, sin inventar un padre unico", () => {
    render(<ConceptSignals insight={insight()} />);
    expect(screen.getByText("Computer Science")).toBeInTheDocument();
    expect(screen.getByText("DevOps")).toBeInTheDocument();
    expect(screen.getByText("tambien en Informática")).toBeInTheDocument();
  });

  /*
   * El nombre del área viene de la base y viene en castellano, asi que en ingles
   * hay que traducirlo por `code`. Se escapaba sin hacer ruido: no rompe nada,
   * no falla ningun tipo, y la ficha simplemente decia «Informática» en medio de
   * una interfaz en ingles. Este test es el unico sitio donde eso se nota.
   */
  it("traduce el nombre del área cuando la interfaz esta en ingles", () => {
    window.localStorage.setItem("phoenix.locale", "en");
    try {
      render(
        <I18nProvider>
          <ConceptSignals insight={insight()} />
        </I18nProvider>,
      );
      expect(screen.getByText("also in Computer science")).toBeInTheDocument();
      expect(screen.queryByText(/Informática/)).not.toBeInTheDocument();
    } finally {
      window.localStorage.removeItem("phoenix.locale");
    }
  });

  it("dice la distancia al fundamento en saltos y el papel en palabras", () => {
    render(<ConceptSignals insight={insight()} />);
    expect(screen.getByText("A 3 saltos de KERNEL")).toBeInTheDocument();
    expect(screen.getByText("Puente entre áreas")).toBeInTheDocument();
    expect(screen.getByText("5 conceptos se apoyan en el")).toBeInTheDocument();
  });

  it("cuenta rutas y bloques sin persistir ningun contador", () => {
    render(<ConceptSignals insight={insight()} />);
    expect(screen.getByText("3 rutas")).toBeInTheDocument();
    expect(screen.getByText("4 bloques")).toBeInTheDocument();
  });

  it("omite el nivel cuando el concepto no alcanza ningun fundamento", () => {
    render(
      <ConceptSignals
        insight={insight({
          foundation: { level: null, isFoundation: false, nearest: null, reachable: 0 },
        })}
      />,
    );
    expect(screen.queryByText("Nivel")).not.toBeInTheDocument();
  });
});
