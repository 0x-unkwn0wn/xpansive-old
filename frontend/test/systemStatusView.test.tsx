import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "../src/api/client.js";
import type { AdminAuditEntry, SystemStatus } from "../src/api/types.js";
import { SystemStatusView } from "../src/views/SystemStatusView.js";

const status: SystemStatus = {
  status: "operational",
  checkedAt: "2026-08-13T12:00:00.000Z",
  api: { status: "operational", uptimeSeconds: 90061, startedAt: "2026-08-12T12:00:00.000Z" },
  database: { status: "operational", latencyMs: 4 },
  build: { version: "0.1.0", commit: "abcdef0123456789", builtAt: "2026-08-13T08:00:00.000Z", node: "v22.10.0" },
  migration: { filename: "0053_learning_path_alternatives.sql", appliedAt: "2026-08-13T08:00:00.000Z" },
  metrics: { spaces: 1, areas: 12, concepts: 300, relations: 320, routes: 40, users: 5, pendingProposals: 3 },
  lastGraphEvent: { sequence: 977, createdAt: "2026-08-13T09:00:00.000Z" },
};

function entry(overrides: Partial<AdminAuditEntry>): AdminAuditEntry {
  return {
    id: 1,
    actor: "0x-unkwn0wn",
    action: "update_user",
    outcome: "success",
    targetType: "user",
    targetId: null,
    requestId: "req-0000000000",
    ipMasked: "203.0.113.0/24",
    userAgent: "Mozilla/5.0",
    occurredAt: "2026-08-13T10:00:00.000Z",
    ...overrides,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("SystemStatusView", () => {
  it("muestra metricas, despliegue y auditoria una vez cargado", async () => {
    vi.spyOn(api, "systemStatus").mockResolvedValue(status);
    vi.spyOn(api, "adminAuditLog").mockResolvedValue({ items: [entry({})], total: 1, limit: 15, offset: 0 });
    render(<SystemStatusView />);

    expect(screen.getByText("Comprobando el sistema…")).toBeInTheDocument();
    expect(await screen.findByText("300")).toBeInTheDocument(); // conceptos
    expect(screen.getByText("3")).toBeInTheDocument(); // propuestas pendientes
    expect(screen.getByText("1 d 1 h 1 min")).toBeInTheDocument(); // 90061s de uptime

    expect(await screen.findByText("Modificó un usuario")).toBeInTheDocument();
    expect(screen.getByText("203.0.113.0/24")).toBeInTheDocument();
  });

  it("muestra un aviso de error si no se puede consultar el estado", async () => {
    vi.spyOn(api, "systemStatus").mockRejectedValue(new Error("502"));
    render(<SystemStatusView />);

    expect(await screen.findByText("No se pudo consultar el estado del sistema")).toBeInTheDocument();
  });

  it("pagina el registro de auditoria pidiendo el siguiente bloque con el offset correcto", async () => {
    vi.spyOn(api, "systemStatus").mockResolvedValue(status);
    const auditLog = vi.spyOn(api, "adminAuditLog")
      .mockResolvedValueOnce({ items: [entry({ id: 1 })], total: 30, limit: 15, offset: 0 })
      .mockResolvedValueOnce({ items: [entry({ id: 2 })], total: 30, limit: 15, offset: 15 });
    const interaction = userEvent.setup();
    render(<SystemStatusView />);

    const previous = await screen.findByRole("button", { name: "Anterior" });
    const next = screen.getByRole("button", { name: "Siguiente" });
    expect(previous).toBeDisabled();
    expect(next).toBeEnabled();
    expect(screen.getByText("1–15 de 30")).toBeInTheDocument();

    await interaction.click(next);

    expect(auditLog).toHaveBeenLastCalledWith(15, 15);
    expect(await screen.findByText("16–30 de 30")).toBeInTheDocument();
  });
});
