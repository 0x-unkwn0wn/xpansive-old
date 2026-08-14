/**
 * ProposalView es donde se decide si un cambio se publica. Los permisos los
 * resuelve el servidor (canReview/canMerge/canEditPayload); lo que aqui importa
 * fijar es que el cliente los obedece sin intentar replicarlos, que explica el
 * motivo cuando un boton no esta disponible en vez de esconderlo, y el caso mas
 * delicado del fichero: aprobar una correccion de traduccion al ingles dispara
 * un merge automatico en la misma interaccion (ver el comentario junto a
 * `review` en ProposalView.tsx).
 */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../src/api/client.js";
import type { MergeOutcome, Proposal, User } from "../src/api/types.js";
import { buildRelationStyles } from "../src/relationStyle.js";
import { ProposalView } from "../src/views/ProposalView.js";

const styles = buildRelationStyles([]);

const author: User = { id: "author-1", username: "autora", email: "autora@test.local", role: "contributor", bio: "" };
const reviewer: User = { id: "reviewer-1", username: "revisor", email: "revisor@test.local", role: "reviewer", bio: "" };
const contributor: User = { id: "otro-1", username: "otro-colaborador", email: "otro@test.local", role: "contributor", bio: "" };

function proposal(overrides: Partial<Proposal>): Proposal {
  return {
    id: "prop-1",
    kind: "create_concept",
    status: "open",
    contentLocale: "es",
    author: { id: author.id, username: author.username },
    createdAt: "2026-08-01T00:00:00.000Z",
    payload: { slug: "tcp", name: "TCP" },
    diff: { summary: "Un cambio propuesto.", changes: [] },
    reviews: [],
    validationReport: { checkedAt: "2026-08-01T00:00:00.000Z", rulesRun: ["r1"], violations: [], errorCount: 0, warningCount: 0, ok: true },
    versionState: { baseVersionId: null, baseVersionNum: null, currentVersionId: null, currentVersionNum: null, isStale: false },
    canReview: true,
    canMerge: false,
    canRebase: false,
    canEditPayload: false,
    targetConceptSlug: null,
    targetRelationId: null,
    ...overrides,
  } as unknown as Proposal;
}

afterEach(() => vi.restoreAllMocks());

describe("ProposalView — quien puede hacer que", () => {
  it("sin sesion, se lee entera y no hay ninguna accion", async () => {
    vi.spyOn(api, "proposal").mockResolvedValue(proposal({}));
    render(<ProposalView id="prop-1" actingUser={null} styles={styles} />);

    expect(await screen.findByText("Estás viendo la propuesta en solo lectura. Revisar y fusionar exige entrar con una cuenta con rol de revisión.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprobar" })).not.toBeInTheDocument();
  });

  it("el autor no puede revisar su propia propuesta", async () => {
    vi.spyOn(api, "proposal").mockResolvedValue(proposal({}));
    render(<ProposalView id="prop-1" actingUser={author} styles={styles} />);

    expect(await screen.findByText("Es tu propuesta. La revisión la hace otra persona.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprobar" })).not.toBeInTheDocument();
  });

  it("un contributor sin rol de revision ve por que no puede revisar", async () => {
    vi.spyOn(api, "proposal").mockResolvedValue(proposal({}));
    render(<ProposalView id="prop-1" actingUser={contributor} styles={styles} />);

    expect(await screen.findByText("Tu rol (contributor) no permite revisar. Hace falta «revisor» o «admin».")).toBeInTheDocument();
  });

  it("bloqueada por errores de validacion: Aprobar y Pedir cambios se deshabilitan, Rechazar sigue disponible", async () => {
    vi.spyOn(api, "proposal").mockResolvedValue(proposal({
      validationReport: { checkedAt: "2026-08-01T00:00:00.000Z", rulesRun: ["r1"], violations: [{ severity: "error", code: "x", message: "m" }], errorCount: 1, warningCount: 0, ok: false } as never,
    }));
    render(<ProposalView id="prop-1" actingUser={reviewer} styles={styles} />);

    expect(await screen.findByRole("button", { name: "Aprobar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Pedir cambios" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Rechazar" })).toBeEnabled();
    expect(screen.getByText(/no puede aprobarse/)).toBeInTheDocument();
  });

  it("una propuesta en estado terminal no ofrece acciones de revision", async () => {
    vi.spyOn(api, "proposal").mockResolvedValue(proposal({ status: "merged" }));
    render(<ProposalView id="prop-1" actingUser={reviewer} styles={styles} />);

    await screen.findByText("Concepto nuevo");
    expect(screen.queryByRole("button", { name: "Aprobar" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Rechazar" })).not.toBeInTheDocument();
  });
});

describe("ProposalView — acciones", () => {
  it("aprobar una correccion de traduccion al ingles funde automaticamente en la misma interaccion", async () => {
    const initial = proposal({ kind: "edit_concept", contentLocale: "en", status: "open" });
    vi.spyOn(api, "proposal").mockResolvedValue(initial);
    const afterReview = proposal({ kind: "edit_concept", contentLocale: "en", status: "approved", canMerge: true });
    vi.spyOn(api, "review").mockResolvedValue(afterReview);
    const merged: MergeOutcome = { entityType: "concept", entityId: "c-1", label: "TCP", versionNum: 3, status: "published" as never, eventSeq: 42, concept: { slug: "tcp" } };
    const mergeAfterApprove = proposal({ kind: "edit_concept", contentLocale: "en", status: "merged" });
    const merge = vi.spyOn(api, "merge").mockResolvedValue({ proposal: mergeAfterApprove, merged });
    const interaction = userEvent.setup();
    render(<ProposalView id="prop-1" actingUser={reviewer} styles={styles} />);

    await interaction.click(await screen.findByRole("button", { name: "Aprobar y aplicar" }));

    expect(api.review).toHaveBeenCalledWith("prop-1", "approve", "");
    expect(merge).toHaveBeenCalledWith("prop-1");
    expect(await screen.findByText("Fusionada")).toBeInTheDocument();
    expect(screen.getByText(/TCP quedó en la versión 3/)).toBeInTheDocument();
  });

  it("aprobar una propuesta normal no fusiona por su cuenta", async () => {
    vi.spyOn(api, "proposal").mockResolvedValue(proposal({}));
    vi.spyOn(api, "review").mockResolvedValue(proposal({ status: "approved" }));
    const merge = vi.spyOn(api, "merge");
    const interaction = userEvent.setup();
    render(<ProposalView id="prop-1" actingUser={reviewer} styles={styles} />);

    await interaction.click(await screen.findByRole("button", { name: "Aprobar" }));

    expect(api.review).toHaveBeenCalledWith("prop-1", "approve", "");
    expect(merge).not.toHaveBeenCalled();
    expect(screen.queryByText("Fusionada")).not.toBeInTheDocument();
  });

  it("una propuesta obsoleta ofrece reaplicar sobre la version vigente", async () => {
    vi.spyOn(api, "proposal").mockResolvedValue(proposal({
      canRebase: true,
      versionState: { baseVersionId: "v1", baseVersionNum: 1, currentVersionId: "v2", currentVersionNum: 2, isStale: true } as never,
    }));
    vi.spyOn(api, "rebase").mockResolvedValue(proposal({ versionState: { baseVersionId: "v2", baseVersionNum: 2, currentVersionId: "v2", currentVersionNum: 2, isStale: false } as never }));
    const interaction = userEvent.setup();
    render(<ProposalView id="prop-1" actingUser={reviewer} styles={styles} />);

    expect(await screen.findByText("Propuesta obsoleta")).toBeInTheDocument();
    await interaction.click(screen.getByRole("button", { name: "Reaplicar sobre la versión vigente" }));

    expect(api.rebase).toHaveBeenCalledWith("prop-1");
    expect(screen.queryByText("Propuesta obsoleta")).not.toBeInTheDocument();
  });

  it("un fallo al revisar muestra el mensaje sin tirar la vista, y el informe si viene con uno", async () => {
    vi.spyOn(api, "proposal").mockResolvedValue(proposal({}));
    vi.spyOn(api, "review").mockRejectedValue(new ApiError(422, "validation_failed", "La base ya no es la vigente.", {
      report: { checkedAt: "2026-08-01T00:00:00.000Z", rulesRun: ["r1"], violations: [{ severity: "error", code: "stale_base", message: "La base cambio." }], errorCount: 1, warningCount: 0, ok: false },
    }));
    const interaction = userEvent.setup();
    render(<ProposalView id="prop-1" actingUser={reviewer} styles={styles} />);

    await interaction.click(await screen.findByRole("button", { name: "Rechazar" }));

    expect(await screen.findByText("No se pudo completar")).toBeInTheDocument();
    expect(screen.getByText("La base ya no es la vigente.")).toBeInTheDocument();
    expect(screen.getByText("La base cambio.")).toBeInTheDocument();
  });
});
