/**
 * DomainAdminView es, por diseno del propio componente, la unica pantalla que
 * crea algo sin pasar por el flujo de propuestas (ver el comentario en
 * DomainAdminView.tsx). Eso hace que sus llamadas a la API sean las que mas
 * importa fijar con un test: un espacio, un area o una clasificacion mal
 * formados aqui no pasan por revision humana antes de existir.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../src/api/client.js";
import type { ConceptKind, Domain, KnowledgeSpace, RelationType } from "../src/api/types.js";
import { DomainAdminView } from "../src/views/DomainAdminView.js";

const space: KnowledgeSpace = { id: "sp-1", code: "computer-science", name: "Informática", description: "" };

const area: Domain = {
  id: "dom-1",
  code: "sec",
  name: "Ciberseguridad",
  description: "Descripcion original",
  publishedRouteCount: 2,
  draftRouteCount: 1,
  conceptCount: 10,
  lastUpdatedAt: null,
  knowledgeSpace: { code: "computer-science", name: "Informática" },
};

function mockLoaded(domains: Domain[] = [area], spaces: KnowledgeSpace[] = [space], kinds: ConceptKind[] = []): void {
  vi.spyOn(api, "domains").mockResolvedValue(domains);
  vi.spyOn(api, "knowledgeSpaces").mockResolvedValue(spaces);
  vi.spyOn(api, "conceptKinds").mockResolvedValue(kinds);
  vi.spyOn(api, "relationTypes").mockResolvedValue([]);
}

afterEach(() => vi.restoreAllMocks());

describe("DomainAdminView", () => {
  it("crea un espacio de conocimiento con los valores recortados", async () => {
    mockLoaded();
    const created: KnowledgeSpace = { id: "sp-2", code: "eng", name: "Ingeniería", description: "" };
    vi.spyOn(api, "createKnowledgeSpace").mockResolvedValue(created);
    const interaction = userEvent.setup();
    render(<DomainAdminView onDomainsChanged={vi.fn()} />);

    const codeField = await screen.findByPlaceholderText("engineering");
    await interaction.type(codeField, "  eng  ");
    await interaction.type(screen.getByPlaceholderText("Engineering"), "  Ingeniería  ");
    await interaction.click(screen.getByRole("button", { name: "Crear espacio" }));

    expect(api.createKnowledgeSpace).toHaveBeenCalledWith({ code: "eng", name: "Ingeniería", description: "" });
    expect(await screen.findByRole("status")).toHaveTextContent("Espacio «Ingeniería» creado.");
    expect(codeField).toHaveValue("");
  });

  it("crea un area con el espacio seleccionado y avisa al padre para refrescar navegacion", async () => {
    mockLoaded();
    const created: Domain = { ...area, id: "dom-2", code: "net", name: "Redes" };
    vi.spyOn(api, "createDomain").mockResolvedValue(created);
    const onDomainsChanged = vi.fn();
    const interaction = userEvent.setup();
    render(<DomainAdminView onDomainsChanged={onDomainsChanged} />);

    await interaction.type(await screen.findByPlaceholderText("sec"), "net");
    await interaction.type(screen.getByPlaceholderText("Ciberseguridad"), "Redes");
    await interaction.click(screen.getByRole("button", { name: "Crear área" }));

    expect(api.createDomain).toHaveBeenCalledWith({
      code: "net",
      name: "Redes",
      description: "",
      knowledgeSpace: "computer-science",
    });
    expect(onDomainsChanged).toHaveBeenCalledOnce();
    expect(await screen.findByRole("status")).toHaveTextContent("Área «Redes» creada.");
  });

  it("muestra el error de la API al crear un area sin perder lo escrito", async () => {
    mockLoaded();
    vi.spyOn(api, "createDomain").mockRejectedValue(new Error("El código ya existe."));
    const interaction = userEvent.setup();
    render(<DomainAdminView onDomainsChanged={vi.fn()} />);

    await interaction.type(await screen.findByPlaceholderText("sec"), "sec");
    await interaction.type(screen.getByPlaceholderText("Ciberseguridad"), "Duplicado");
    await interaction.click(screen.getByRole("button", { name: "Crear área" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("El código ya existe.");
    expect(screen.getByPlaceholderText("sec")).toHaveValue("sec");
  });

  it("declara una clasificacion nueva, compartida por todo el catalogo", async () => {
    mockLoaded();
    const created: ConceptKind = { id: "kind-1", code: "vulnerability", label: "Vulnerabilidad" };
    vi.spyOn(api, "createConceptKind").mockResolvedValue(created);
    const interaction = userEvent.setup();
    render(<DomainAdminView onDomainsChanged={vi.fn()} />);

    await interaction.type(await screen.findByPlaceholderText("vulnerability"), "vulnerability");
    await interaction.type(screen.getByPlaceholderText("Vulnerabilidad"), "Vulnerabilidad");
    await interaction.click(screen.getByRole("button", { name: "Declarar clasificación" }));

    expect(api.createConceptKind).toHaveBeenCalledWith({ code: "vulnerability", label: "Vulnerabilidad" });
    expect(await screen.findByRole("status")).toHaveTextContent("Clasificación «Vulnerabilidad» declarada.");
  });

  it("el boton Guardar de un area solo se habilita si la descripcion cambio, y llama a updateDomain con su code", async () => {
    mockLoaded();
    vi.spyOn(api, "updateDomain").mockResolvedValue({ ...area, description: "Nueva descripcion" } as Domain);
    const interaction = userEvent.setup();
    render(<DomainAdminView onDomainsChanged={vi.fn()} />);

    const row = (await screen.findByText("Ciberseguridad")).closest("tr")!;
    const saveButton = within(row).getByRole("button", { name: "Guardar" });
    expect(saveButton).toBeDisabled();

    const textarea = within(row).getByLabelText("Descripción de Ciberseguridad");
    await interaction.clear(textarea);
    await interaction.type(textarea, "Nueva descripcion");
    expect(saveButton).toBeEnabled();

    await interaction.click(saveButton);

    expect(api.updateDomain).toHaveBeenCalledWith("sec", { description: "Nueva descripcion" });
  });

  it("crea y desactiva tipos dentro del espacio seleccionado", async () => {
    mockLoaded();
    const relation = { id: "rt-1", code: "influences", label: "Influye en", group: "causal", direction: "forward", weight: 0.6, displayPriority: 20, active: true, inverseCode: null, description: "", isSymmetric: false, isTransitive: false, allowCycles: true, cardinality: "many-to-many", inDependencies: false, inLearning: false, inSimilarity: true } as RelationType;
    vi.mocked(api.relationTypes).mockResolvedValue([]);
    vi.spyOn(api, "createRelationType").mockResolvedValue(relation);
    vi.spyOn(api, "updateRelationType").mockResolvedValue({ ...relation, active: false });
    const interaction = userEvent.setup();
    render(<DomainAdminView onDomainsChanged={vi.fn()} />);

    const section = (await screen.findByRole("heading", { name: "Ontología de relaciones" })).closest("section")!;
    const fields = within(section).getAllByRole("textbox");
    await interaction.type(fields[0]!, "influences");
    await interaction.type(fields[1]!, "Influye en");
    await interaction.click(within(section).getByRole("button", { name: "Guardar tipo" }));
    expect(api.createRelationType).toHaveBeenCalledWith("computer-science", expect.objectContaining({ code: "influences", label: "Influye en" }));

    await interaction.click(await within(section).findByRole("button", { name: "Desactivar" }));
    expect(api.updateRelationType).toHaveBeenCalledWith("computer-science", "influences", expect.objectContaining({ active: false }));
  });
});
