import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../src/api/client.js";
import type { TranslationReviewItem } from "../src/api/types.js";
import { TranslationReviewView } from "../src/views/TranslationReviewView.js";

function item(overrides: Partial<TranslationReviewItem>): TranslationReviewItem {
  return {
    slug: "tcp",
    sourceName: "TCP",
    name: "TCP",
    qualityFlags: [],
    updatedAt: "2026-08-13T00:00:00.000Z",
    ...overrides,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("TranslationReviewView", () => {
  it("lista las traducciones retenidas con sus hallazgos", async () => {
    vi.spyOn(api, "translationsNeedingReview").mockResolvedValue({
      items: [item({ slug: "tcp", qualityFlags: ["false_friend"] }), item({ slug: "udp", name: "UDP", qualityFlags: [] })],
      total: 2,
    });
    render(<TranslationReviewView />);

    expect(await screen.findByText("false_friend")).toBeInTheDocument();
    expect(screen.getAllByText("—")).toHaveLength(1); // udp, sin hallazgos
  });

  it("sin pendientes, muestra el estado vacio", async () => {
    vi.spyOn(api, "translationsNeedingReview").mockResolvedValue({ items: [], total: 0 });
    render(<TranslationReviewView />);

    expect(await screen.findByText("No hay traducciones pendientes de revisión.")).toBeInTheDocument();
  });

  it("aprobar quita el elemento de la lista y no bloquea el resto mientras se aprueba", async () => {
    vi.spyOn(api, "translationsNeedingReview").mockResolvedValue({
      items: [item({ slug: "tcp" }), item({ slug: "udp", sourceName: "UDP", name: "User Datagram Protocol" })],
      total: 2,
    });
    const approve = vi.spyOn(api, "approveConceptTranslation").mockResolvedValue(undefined as never);
    const interaction = userEvent.setup();
    render(<TranslationReviewView />);

    const rows = await screen.findAllByRole("row");
    const tcpRow = rows.find((row) => row.textContent?.includes("TCP"))!;
    await interaction.click(within(tcpRow).getByRole("button", { name: "Aprobar y publicar" }));

    expect(approve).toHaveBeenCalledWith("tcp", "en");
    expect(await screen.findByText("User Datagram Protocol")).toBeInTheDocument();
    expect(screen.queryByText("TCP")).not.toBeInTheDocument();
  });

  it("muestra un aviso si la lista no se puede cargar", async () => {
    vi.spyOn(api, "translationsNeedingReview").mockRejectedValue(new Error("500"));
    render(<TranslationReviewView />);

    expect(await screen.findByText("No se pudieron cargar las traducciones")).toBeInTheDocument();
  });
});
