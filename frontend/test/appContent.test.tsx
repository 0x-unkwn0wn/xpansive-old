import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppContent } from "../src/components/AppContent.js";
import type { Route } from "../src/router.js";

function renderRoute(route: Route, user: null | undefined) {
  render(
    <AppContent
      route={route}
      domains={[]}
      knowledgeSpace="computer-science"
      styles={new Map()}
      user={user}
      bootError={null}
      sidebarCollapsed={false}
      onToggleSidebar={vi.fn()}
      onUserUpdated={vi.fn()}
      onSignedOut={vi.fn()}
      onDomainsChanged={vi.fn()}
    />,
  );
}

describe("guardas de vistas", () => {
  it("conserva una ruta de edicion mientras pide iniciar sesion", () => {
    renderRoute({ view: "profile" }, null);
    expect(screen.getByRole("heading", { name: "Hace falta una cuenta" })).toBeInTheDocument();
  });

  it("no muestra prematuramente el rechazo mientras resuelve la sesion", () => {
    renderRoute({ view: "users" }, undefined);
    expect(screen.getByText("Cargando…")).toBeInTheDocument();
    expect(screen.queryByText("Hace falta rol admin")).not.toBeInTheDocument();
  });

  it("bloquea administracion para una sesion anonima", () => {
    renderRoute({ view: "domains" }, null);
    expect(screen.getByRole("heading", { name: "Hace falta rol admin" })).toBeInTheDocument();
  });

  it("no muestra propuestas a una sesion anonima", () => {
    renderRoute({ view: "proposals" }, null);
    expect(screen.getByRole("heading", { name: "Hace falta una cuenta" })).toBeInTheDocument();
  });
});
