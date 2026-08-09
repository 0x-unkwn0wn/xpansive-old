/**
 * El idioma de CONTENIDO que se edita en una propuesta ("edit_concept") tiene
 * que ser una eleccion explicita del autor, nunca algo que se deduzca del
 * idioma de la interfaz. Aqui se prueba justo eso: que el selector de idioma
 * de contenido y el selector de idioma de interfaz son cosas independientes, y
 * que alternar entre "es" y "en" durante la edicion no contamina el borrador
 * de un idioma con lo que se escribio en el otro.
 */
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../src/api/client.js";
import type { ConceptDetail, ConceptTranslationReview, Proposal, User } from "../src/api/types.js";
import { I18nProvider } from "../src/i18n.js";
import { ProposeView } from "../src/views/ProposeView.js";

const actingUser: User = {
  id: "00000000-0000-0000-0000-000000000002",
  username: "autor",
  email: "autor@test.local",
  role: "contributor",
  bio: "",
};

const spanish: ConceptDetail = {
  aliases: [],
  id: "00000000-0000-0000-0000-000000000010",
  kind: { code: "abstract_concept", label: "Concepto abstracto" },
  name: "solicitud",
  slug: "solicitud",
  status: "published",
  summary: "Una solicitud.",
  versionNum: 1,
  body: null,
  versionId: "00000000-0000-0000-0000-000000000011",
  createdAt: new Date().toISOString(),
  createdBy: { id: "00000000-0000-0000-0000-000000000001", username: "autor" },
  sources: [],
  versionCount: 1,
  relations: [],
  usedIn: [],
};

const englishTranslation: ConceptTranslationReview = {
  slug: "solicitud",
  name: "petition",
  aliases: [],
  summary: "A petition.",
  body: null,
  status: "published",
  qualityFlags: [],
};

function mockApi(): void {
  vi.spyOn(api, "conceptKinds").mockResolvedValue([]);
  vi.spyOn(api, "relationTypes").mockResolvedValue([]);
  vi.spyOn(api, "concepts").mockResolvedValue({ items: [], total: 0 });
  vi.spyOn(api, "knowledgeSpaces").mockResolvedValue([]);
  vi.spyOn(api, "concept").mockResolvedValue(spanish);
  vi.spyOn(api, "conceptTranslation").mockResolvedValue(englishTranslation);
  vi.spyOn(api, "createProposal").mockResolvedValue({ id: "proposal-1" } as unknown as Proposal);
}

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.removeItem("phoenix.locale");
});

describe("ProposeView — edicion localizada", () => {
  it("arranca en espanol y no pisa ese borrador al alternar el selector de idioma", async () => {
    window.localStorage.setItem("phoenix.locale", "es");
    mockApi();
    const interaction = userEvent.setup();
    render(
      <I18nProvider>
        <ProposeView kind="edit_concept" slug="solicitud" actingUser={actingUser} />
      </I18nProvider>,
    );

    const name = await screen.findByLabelText("Nombre");
    await waitFor(() => expect(name).toHaveValue("solicitud"));

    await interaction.selectOptions(screen.getByLabelText(/Idioma del contenido/), "en");
    await waitFor(() => expect(name).toHaveValue("petition"));

    await interaction.clear(name);
    await interaction.type(name, "request");
    expect(name).toHaveValue("request");

    // Volver a espanol tiene que ensenar el borrador espanol intacto, sin
    // rastro de "request".
    await interaction.selectOptions(screen.getByLabelText(/Idioma del contenido/), "es");
    expect(name).toHaveValue("solicitud");

    // Y volver a ingles conserva la correccion: ni se perdio, ni se volvio a
    // pedir al servidor (conceptTranslation solo se llamo una vez).
    await interaction.selectOptions(screen.getByLabelText(/Idioma del contenido/), "en");
    expect(name).toHaveValue("request");
    expect(api.conceptTranslation).toHaveBeenCalledTimes(1);
  });

  it("envia locale=\"en\" explicito aunque la interfaz este en espanol, y solo el campo que cambio", async () => {
    window.localStorage.setItem("phoenix.locale", "es");
    mockApi();
    const interaction = userEvent.setup();
    render(
      <I18nProvider>
        <ProposeView kind="edit_concept" slug="solicitud" actingUser={actingUser} />
      </I18nProvider>,
    );

    await interaction.selectOptions(screen.getByLabelText(/Idioma del contenido/), "en");
    const name = await screen.findByLabelText("Nombre");
    await waitFor(() => expect(name).toHaveValue("petition"));
    await interaction.clear(name);
    await interaction.type(name, "request");

    await interaction.click(screen.getByRole("button", { name: "Abrir la propuesta" }));

    await waitFor(() => expect(api.createProposal).toHaveBeenCalledTimes(1));
    const [body] = vi.mocked(api.createProposal).mock.calls[0]!;
    expect(body).toMatchObject({
      kind: "edit_concept",
      targetSlug: "solicitud",
      payload: { locale: "en", name: "request" },
    });
    // Ni resumen ni alias cambiaron: no deben aparecer en el payload, y desde
    // luego no debe aparecer nada del espanol.
    expect((body as { payload: Record<string, unknown> }).payload).not.toHaveProperty("summary");
    expect((body as { payload: Record<string, unknown> }).payload).not.toHaveProperty("kind");
  });

  it("no ofrece el idioma de interfaz como fuente del idioma editado: cambiar de interfaz no toca el borrador", async () => {
    window.localStorage.setItem("phoenix.locale", "en");
    mockApi();
    const interaction = userEvent.setup();
    render(
      <I18nProvider>
        <ProposeView kind="edit_concept" slug="solicitud" actingUser={actingUser} />
      </I18nProvider>,
    );

    // La interfaz esta en ingles, pero el idioma de CONTENIDO sigue siendo
    // una eleccion aparte: el selector arranca en "en" como sugerencia, y el
    // autor lo cambia a español sin que nada mas se mueva solo.
    await interaction.selectOptions(screen.getByLabelText(/Content language/), "es");
    const name = await screen.findByLabelText("Name");
    await waitFor(() => expect(name).toHaveValue("solicitud"));

    await interaction.clear(name);
    await interaction.type(name, "petición corregida");

    await interaction.click(screen.getByRole("button", { name: "Open proposal" }));

    await waitFor(() => expect(api.createProposal).toHaveBeenCalledTimes(1));
    const [body] = vi.mocked(api.createProposal).mock.calls[0]!;
    expect(body).toMatchObject({ payload: { locale: "es", name: "petición corregida" } });
  });

  it("una creacion no ofrece selector de idioma y tiene un unico campo Nombre", async () => {
    window.localStorage.setItem("phoenix.locale", "es");
    mockApi();
    render(
      <I18nProvider>
        <ProposeView kind="create_concept" slug={null} actingUser={actingUser} />
      </I18nProvider>,
    );

    await screen.findByLabelText(/Slug/);
    expect(screen.queryByLabelText(/Idioma del contenido/)).not.toBeInTheDocument();
    expect(screen.getAllByLabelText("Nombre")).toHaveLength(1);
  });
});
