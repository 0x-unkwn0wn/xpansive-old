/**
 * La ficha completa, con el analisis derivado enchufado.
 *
 * Los componentes derivados tienen sus propios tests; lo que se comprueba aqui es
 * el CABLEADO, que es lo que ninguno de ellos ve:
 *
 *  1. Que las conexiones salgan agrupadas por significado y no en lista plana.
 *  2. Que si el analisis falla, **la ficha se lea igual**. Es la propiedad que
 *     justifica pedirlo en una peticion aparte, y la que se rompe sola el dia que
 *     alguien lo meta en el `Promise.all` del contenido.
 *  3. Que las equivalencias se pinten arriba, junto a los alias, y no otra vez
 *     entre las conexiones.
 */
import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ConceptDetail, ConceptInsight, RelationType } from "../src/api/types.js";
import { I18nProvider } from "../src/i18n.js";
import { buildRelationStyles } from "../src/relationStyle.js";

const concept = vi.fn();
const conceptInsight = vi.fn();
const conceptVersions = vi.fn();
const relations = vi.fn();

vi.mock("../src/api/client.js", async () => {
  const actual = await vi.importActual<typeof import("../src/api/client.js")>(
    "../src/api/client.js",
  );
  return {
    ...actual,
    api: {
      concept: (slug: string) => concept(slug),
      conceptInsight: (slug: string, perspective?: string) => conceptInsight(slug, perspective),
      conceptVersions: (slug: string) => conceptVersions(slug),
      relations: (options: unknown) => relations(options),
    },
  };
});

const { ArticleView } = await import("../src/views/ArticleView.js");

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
  type({ code: "part_of", label: "Es parte de", group: "architecture", direction: "forward", inDependencies: true, inLearning: true, displayPriority: 12 }),
  type({ code: "equivalent_to", label: "Es equivalente a", group: "equivalence", direction: "peer", isSymmetric: true, allowCycles: true, inSimilarity: false, displayPriority: 5 }),
]);

function ref(slug: string) {
  return { id: slug, slug, name: slug.toUpperCase(), kind: null, status: "published" as const };
}

const DETAIL: ConceptDetail = {
  id: "docker",
  slug: "docker",
  name: "Docker",
  aliases: [],
  summary: "Plataforma de contenedores.",
  status: "published",
  versionNum: 3,
  kind: { code: "tool", label: "Herramienta" },
  body: null,
  versionId: "v3",
  createdAt: "2026-01-01T00:00:00.000Z",
  createdBy: { id: "u1", username: "ana" },
  sources: [],
  versionCount: 3,
  relations: [
    {
      relationId: "r1",
      direction: "outgoing",
      type: { code: "requires", label: "Requiere", inverseLabel: "Es requerido por" },
      other: { id: "kernel", slug: "kernel", name: "Kernel", status: "published" },
      status: "published",
    },
    {
      relationId: "r2",
      direction: "outgoing",
      type: { code: "part_of", label: "Es parte de", inverseLabel: null },
      other: { id: "linux", slug: "linux", name: "Linux", status: "published" },
      status: "published",
    },
    {
      relationId: "r3",
      direction: "outgoing",
      type: { code: "equivalent_to", label: "Es equivalente a", inverseLabel: null },
      other: { id: "moby", slug: "moby", name: "Moby", status: "published" },
      status: "published",
    },
  ],
  usedIn: [],
} as ConceptDetail;

const INSIGHT: ConceptInsight = {
  revision: "r1",
  concept: ref("docker"),
  placement: {
    space: { code: "computer-science", name: "Computer Science" },
    primaryDomain: { code: "devops", name: "DevOps", routeCount: 1 },
    domains: [{ code: "devops", name: "DevOps", routeCount: 1, blockCount: 1 }],
    routeCount: 1,
    blockCount: 1,
    publishedRouteCount: 1,
  },
  foundation: { level: 2, isFoundation: false, nearest: ref("kernel"), reachable: 1 },
  structure: {
    role: "hub",
    degree: 3,
    dependentReach: 0,
    betweenness: 0,
    closeness: 1,
    pagerank: 0.5,
    domainSpread: 1,
    rank: 9,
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
  equivalents: [ref("moby")],
  neighborhood: {
    nodes: [
      { slug: "docker", name: "Docker", kind: "tool", status: "published", degree: 3, hop: 0 },
      { slug: "kernel", name: "Kernel", kind: null, status: "published", degree: 9, hop: 1 },
    ],
    edges: [
      { id: "r1", sourceSlug: "docker", targetSlug: "kernel", type: "requires", label: "Requiere", emphasis: "primary" },
    ],
    totalNeighbors: 1,
    hiddenNeighbors: 0,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  concept.mockResolvedValue(DETAIL);
  conceptInsight.mockResolvedValue(INSIGHT);
  conceptVersions.mockResolvedValue([]);
  relations.mockResolvedValue({ total: 0, items: [] });
});

function renderArticle(canEdit = false, english = false) {
  const article = (
    <ArticleView slug="docker" styles={styles} canEdit={canEdit} canCorrectTranslation={false} />
  );
  if (english) {
    window.localStorage.setItem("phoenix.locale", "en");
    render(<I18nProvider>{article}</I18nProvider>);
    return;
  }
  render(article);
}

describe("ArticleView con analisis derivado", () => {
  it("no revela el estado interno de traduccion a visitantes", async () => {
    concept.mockResolvedValue({ ...DETAIL, translationStatus: "manual" });

    renderArticle(false, true);

    expect(await screen.findByRole("heading", { name: /Connections/ })).toBeInTheDocument();
    expect(screen.queryByText(/automatic translator will not overwrite/i)).not.toBeInTheDocument();
  });

  it("muestra el estado interno de traduccion a usuarios autenticados", async () => {
    concept.mockResolvedValue({ ...DETAIL, translationStatus: "manual" });

    renderArticle(true, true);

    expect(await screen.findByText(/automatic translator will not overwrite/i)).toBeInTheDocument();
  });

  it("agrupa las conexiones por significado en vez de listarlas planas", async () => {
    renderArticle();
    // Por rol y no por texto: "Dependencias" tambien es el nombre de una
    // perspectiva del mini-grafo, y lo que se comprueba aqui es el titulo del grupo.
    expect(await screen.findByRole("heading", { name: /Dependencias/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /Arquitectura/ })).toBeInTheDocument();
  });

  it("compone la frase determinista a partir de las mismas aristas", async () => {
    renderArticle();
    expect(await screen.findByText("Docker requiere Kernel y es parte de Linux.")).toBeInTheDocument();
  });

  it("pinta la equivalencia arriba y no otra vez entre las conexiones", async () => {
    renderArticle();
    expect(await screen.findByText(/Equivale a MOBY/)).toBeInTheDocument();
    expect(screen.queryByText("Equivalencias")).not.toBeInTheDocument();
  });

  it("situa el concepto y no repite prerrequisitos y dependencias", async () => {
    renderArticle();
    expect(await screen.findByText("Computer Science")).toBeInTheDocument();
    expect(screen.getByText("Antes de aprender esto")).toBeInTheDocument();
    expect(screen.queryByText("Depende de")).not.toBeInTheDocument();
  });

  it("se lee igual si el analisis falla: el contenido no depende de lo derivado", async () => {
    conceptInsight.mockRejectedValue(new Error("sin analisis"));
    renderArticle();

    expect(await screen.findByRole("heading", { level: 1, name: "Docker" })).toBeInTheDocument();
    expect(screen.getByText("Plataforma de contenedores.")).toBeInTheDocument();
    // Las conexiones son contenido publicado y siguen ahi.
    expect(screen.getByRole("heading", { name: /Dependencias/ })).toBeInTheDocument();
    // Lo derivado desaparece entero, sin dejar huecos ni mensajes de error.
    await waitFor(() => {
      expect(screen.queryByText("Antes de aprender esto")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("Explorar el mapa")).not.toBeInTheDocument();
  });

  it("pide el analisis aparte del contenido, para poder fallar por separado", async () => {
    renderArticle();
    await screen.findByRole("heading", { name: /Dependencias/ });
    expect(concept).toHaveBeenCalledWith("docker");
    expect(conceptInsight).toHaveBeenCalledWith("docker", "all");
  });
});
