import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../src/api/client.js";
import type { Proposal } from "../src/api/types.js";
import { ProposalsView } from "../src/views/ProposalsView.js";

function proposal(overrides: Partial<Proposal>): Proposal {
  return {
    id: "prop-1",
    kind: "create_concept",
    status: "open",
    contentLocale: "es",
    author: { id: "user-1", username: "autora" },
    payload: { slug: "tcp" },
    validationReport: null,
    targetConceptSlug: null,
    targetRelationId: null,
    ...overrides,
  } as unknown as Proposal;
}

function report(overrides: { errors?: number; warnings?: number }): Proposal["validationReport"] {
  const violations = [
    ...Array.from({ length: overrides.errors ?? 0 }, () => ({ severity: "error", code: "x", message: "m" })),
    ...Array.from({ length: overrides.warnings ?? 0 }, () => ({ severity: "warning", code: "x", message: "m" })),
  ];
  return { checkedAt: "2026-08-13T00:00:00.000Z", rulesRun: ["r1"], violations } as unknown as Proposal["validationReport"];
}

afterEach(() => vi.restoreAllMocks());

describe("ProposalsView", () => {
  it("lista propuestas con estado, tipo, autor y senal de validacion", async () => {
    vi.spyOn(api, "proposals").mockResolvedValue({
      items: [
        proposal({ id: "p-clean", kind: "create_concept", status: "open", payload: { slug: "tcp" }, validationReport: report({}) }),
        proposal({ id: "p-error", kind: "edit_concept", status: "changes_requested", contentLocale: "en", targetConceptSlug: "http", validationReport: report({ errors: 2 }) }),
        proposal({ id: "p-unvalidated", kind: "deprecate_concept", status: "merged", targetConceptSlug: "udp", validationReport: null }),
      ],
      total: 3,
    } as never);
    render(<ProposalsView canEdit />);

    const clean = (await screen.findByText("tcp")).closest("a")!;
    expect(within(clean).getByText("abierta")).toBeInTheDocument();
    expect(within(clean).getByText("Concepto nuevo")).toBeInTheDocument();
    expect(within(clean).getByText("limpia")).toBeInTheDocument();

    const withErrors = screen.getByText("http").closest("a")!;
    expect(within(withErrors).getByText("cambios pedidos")).toBeInTheDocument();
    expect(within(withErrors).getByText("EN")).toBeInTheDocument();
    expect(within(withErrors).getByText("2 errores")).toBeInTheDocument();

    const unvalidated = screen.getByText("udp").closest("a")!;
    expect(within(unvalidated).getByText("sin validar")).toBeInTheDocument();
  });

  it("al elegir un filtro, pide al servidor solo las propuestas de ese estado", async () => {
    const proposals = vi.spyOn(api, "proposals").mockResolvedValue({ items: [], total: 0 } as never);
    const interaction = userEvent.setup();
    render(<ProposalsView canEdit={false} />);
    await screen.findByText("No hay propuestas con ese filtro.");

    await interaction.click(screen.getByRole("button", { name: "Aprobadas" }));

    expect(proposals).toHaveBeenLastCalledWith({ status: "approved" });
  });

  it("el vacio invita a abrir una propuesta solo cuando canEdit es true", async () => {
    vi.spyOn(api, "proposals").mockResolvedValue({ items: [], total: 0 } as never);
    const { rerender } = render(<ProposalsView canEdit={false} />);

    expect(await screen.findByText("No hay propuestas con ese filtro.")).toBeInTheDocument();
    expect(screen.queryByText(/Abre una desde/)).not.toBeInTheDocument();

    rerender(<ProposalsView canEdit />);
    expect(await screen.findByText(/Abre una desde/)).toBeInTheDocument();
  });

  it("muestra un aviso si la lista no se puede cargar", async () => {
    vi.spyOn(api, "proposals").mockRejectedValue(new Error("500"));
    render(<ProposalsView canEdit={false} />);

    expect(await screen.findByText("No se pudieron cargar las propuestas")).toBeInTheDocument();
  });
});
