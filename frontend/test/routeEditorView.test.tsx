/**
 * RouteEditorView compone el payload de una propuesta create_path/edit_path.
 * Lo que mas importa fijar con un test no es la superficie pedagogica (objetivos,
 * alternativas, sugerencias son herramientas editoriales, de menor riesgo), sino
 * dos cosas que el propio fichero documenta como invariantes: el selector de
 * conceptos busca en el catalogo GLOBAL del espacio de conocimiento (no en "los
 * conceptos de este dominio", que es justo el bug que la migracion 0014
 * corrigio), y las comprobaciones de forma antes de abrir la propuesta —
 * bloque vacio, sin concepto primary, intro demasiado larga — que evitan que
 * un borrador incompleto llegue a validacion.
 */
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../src/api/client.js";
import type { ConceptSummary, Domain, LearningPathDetail, Proposal } from "../src/api/types.js";
import { RouteEditorView } from "../src/views/RouteEditorView.js";

const secDomain: Domain = {
  id: "dom-1", code: "sec", name: "Ciberseguridad", description: "",
  publishedRouteCount: 0, draftRouteCount: 0, conceptCount: 0, lastUpdatedAt: null,
  knowledgeSpace: { code: "computer-science", name: "Informática" },
};

const tcp: ConceptSummary = {
  id: "concept-tcp", name: "TCP", slug: "tcp", kind: { code: "protocol", label: "Protocolo" },
  aliases: [], status: "published", summary: null, versionNum: 1,
} as unknown as ConceptSummary;
const udp = { ...tcp, id: "concept-udp", name: "UDP", slug: "udp" } as ConceptSummary;

function mockCatalog(concepts: ConceptSummary[] = [tcp]): void {
  vi.spyOn(api, "domains").mockResolvedValue([secDomain]);
  vi.spyOn(api, "concepts").mockResolvedValue({ items: concepts, total: concepts.length } as never);
  vi.spyOn(api, "pedagogyGoals").mockResolvedValue([]);
}

async function fillTitle(interaction: ReturnType<typeof userEvent.setup>, value: string): Promise<void> {
  await interaction.type(await screen.findByLabelText("Título"), value);
}

async function addConceptToFirstBlock(interaction: ReturnType<typeof userEvent.setup>): Promise<void> {
  const select = screen.getByText("TCP (tcp)").closest("select")!;
  await interaction.selectOptions(select, "concept-tcp");
  await interaction.click(screen.getByRole("button", { name: "Añadir concepto" }));
}

afterEach(() => vi.restoreAllMocks());

describe("RouteEditorView — catalogo de conceptos", () => {
  it("pide el catalogo global del espacio de conocimiento, no filtrado por dominio", async () => {
    mockCatalog();
    render(<RouteEditorView domain="sec" slug={null} />);

    await screen.findByRole("button", { name: "Crear propuesta" });

    expect(api.concepts).toHaveBeenCalledWith({ status: "published", knowledgeSpace: "computer-science" });
  });
});

describe("RouteEditorView — validaciones antes de abrir la propuesta", () => {
  it("no deja crear una propuesta si un bloque no tiene ningun concepto", async () => {
    mockCatalog();
    const createProposal = vi.spyOn(api, "createProposal");
    const interaction = userEvent.setup();
    render(<RouteEditorView domain="sec" slug={null} />);

    await fillTitle(interaction, "Fundamentos de red");
    await interaction.click(screen.getByRole("button", { name: "Crear propuesta" }));

    expect(await screen.findByText('El bloque "Bloque 1" necesita al menos un concepto.')).toBeInTheDocument();
    expect(createProposal).not.toHaveBeenCalled();
  });

  it("no deja crear una propuesta si la introduccion de un bloque supera el limite de palabras", async () => {
    mockCatalog();
    const createProposal = vi.spyOn(api, "createProposal");
    const interaction = userEvent.setup();
    render(<RouteEditorView domain="sec" slug={null} />);

    await fillTitle(interaction, "Fundamentos de red");
    // fireEvent en vez de userEvent.type: 121 palabras tecleadas caracter a
    // caracter agotarian el timeout del test sin aportar nada a lo que se prueba.
    fireEvent.change(screen.getByLabelText(/Texto editorial/), { target: { value: "palabra ".repeat(121).trim() } });
    await interaction.click(screen.getByRole("button", { name: "Crear propuesta" }));

    expect(await screen.findByText('El bloque "Bloque 1" supera las 120 palabras.')).toBeInTheDocument();
    expect(createProposal).not.toHaveBeenCalled();
  });

  it("no deja crear una propuesta si un bloque con conceptos no tiene ninguno primary", async () => {
    mockCatalog();
    const createProposal = vi.spyOn(api, "createProposal");
    const interaction = userEvent.setup();
    render(<RouteEditorView domain="sec" slug={null} />);

    await fillTitle(interaction, "Fundamentos de red");
    await addConceptToFirstBlock(interaction);
    const conceptRow = screen.getByText("TCP", { selector: "strong" }).closest("li")!;
    await interaction.selectOptions(within(conceptRow).getByRole("combobox"), "support");
    await interaction.click(screen.getByRole("button", { name: "Crear propuesta" }));

    expect(await screen.findByText('El bloque "Bloque 1" necesita un concepto primary.')).toBeInTheDocument();
    expect(createProposal).not.toHaveBeenCalled();
  });
});

describe("RouteEditorView — crear y editar", () => {
  it("una ruta nueva envia create_path con el slug derivado del titulo y el concepto anadido", async () => {
    mockCatalog();
    vi.spyOn(api, "createProposal").mockResolvedValue({ id: "prop-99" } as unknown as Proposal);
    const interaction = userEvent.setup();
    render(<RouteEditorView domain="sec" slug={null} />);

    await fillTitle(interaction, "Fundamentos de red");
    await addConceptToFirstBlock(interaction);
    // Al anadirse, deja de estar disponible en el propio selector: no se puede
    // enlazar el mismo concepto dos veces en el mismo bloque.
    expect(screen.queryByText("TCP (tcp)")).not.toBeInTheDocument();

    await interaction.click(screen.getByRole("button", { name: "Crear propuesta" }));

    expect(api.createProposal).toHaveBeenCalledWith(
      expect.objectContaining({
        kind: "create_path",
        payload: expect.objectContaining({
          domain: "sec",
          title: "Fundamentos de red",
          slug: "fundamentos-de-red",
          blocks: [
            {
              position: 1,
              title: "Bloque 1",
              intro: "",
              concepts: [{ conceptId: "concept-tcp", role: "primary", context: "", required: true }],
            },
          ],
        }),
      }),
    );
    const [body] = vi.mocked(api.createProposal).mock.calls[0]!;
    expect(body).not.toHaveProperty("targetPathSlug");
  });

  it("editar una ruta existente precarga el formulario, bloquea el slug y envia edit_path con targetPathSlug", async () => {
    mockCatalog();
    const existingRoute = {
      id: "route-1",
      slug: "fundamentos-red",
      title: "Fundamentos de red",
      description: "Introduccion a redes.",
      difficulty: "beginner",
      type: "main",
      estimatedMinutes: 90,
      prerequisites: [],
      learningOutcome: "",
      status: "published",
      domain: { code: "sec", name: "Ciberseguridad" },
      createdBy: { id: "author-1", username: "autora" },
      createdAt: "2026-08-01T00:00:00.000Z",
      updatedAt: "2026-08-01T00:00:00.000Z",
      blockCount: 1,
      totalBlocks: 1,
      totalConcepts: 1,
      coverage: { complete: true, outcomeConceptCount: 1, routeConceptCount: 1 },
      prerequisiteConcepts: [],
      outcomes: [],
      objectives: [],
      selection: { priority: 100, goalCodes: [] },
      alternatives: [],
      blocks: [{
        id: "block-1", title: "Capa de transporte", intro: "Por que empezar aqui.", position: 1,
        concepts: [{ id: "link-1", concept: { id: "concept-tcp", name: "TCP", slug: "tcp", type: { code: "protocol", label: "Protocolo" } }, context: "Contexto existente", required: true, role: "primary", position: 1 }],
      }],
    } as unknown as LearningPathDetail;
    vi.spyOn(api, "route").mockResolvedValue(existingRoute);
    vi.spyOn(api, "createProposal").mockResolvedValue({ id: "prop-100" } as unknown as Proposal);
    const interaction = userEvent.setup();
    render(<RouteEditorView domain="sec" slug="fundamentos-red" />);

    const titleField = await screen.findByLabelText("Título");
    expect(titleField).toHaveValue("Fundamentos de red");
    expect(screen.getByLabelText(/^Slug/)).toHaveValue("fundamentos-red");
    expect(screen.getByLabelText(/^Slug/)).toHaveAttribute("readonly");

    await interaction.click(screen.getByRole("button", { name: "Crear propuesta" }));

    const [body] = vi.mocked(api.createProposal).mock.calls[0]!;
    expect(body).toMatchObject({ kind: "edit_path", targetPathSlug: "fundamentos-red" });
  });

  it("expone conexiones avanzadas y las serializa por aparición", async () => {
    mockCatalog([tcp, udp]);
    vi.spyOn(api, "createProposal").mockResolvedValue({ id: "prop-edge" } as unknown as Proposal);
    const interaction = userEvent.setup();
    render(<RouteEditorView domain="sec" slug={null} />);
    await fillTitle(interaction, "Ruta ramificada");
    await addConceptToFirstBlock(interaction);
    const udpSelect = screen.getByText("UDP (udp)").closest("select")!;
    await interaction.selectOptions(udpSelect, "concept-udp");
    await interaction.click(screen.getByRole("button", { name: "Añadir concepto" }));
    await interaction.click(screen.getByLabelText("Definir conexiones explícitas"));
    await interaction.click(screen.getByRole("button", { name: "Añadir conexión" }));
    await interaction.selectOptions(screen.getByLabelText("Conexión"), "prerequisite");
    await interaction.click(screen.getByRole("button", { name: "Crear propuesta" }));

    expect(vi.mocked(api.createProposal).mock.calls[0]![0]).toMatchObject({ payload: { edges: [{ source: { block: 1, item: 1 }, target: { block: 1, item: 2 }, kind: "prerequisite", required: true }] } });
  });
});
