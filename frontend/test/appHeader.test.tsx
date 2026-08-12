import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppHeader } from "../src/components/AppHeader.js";

const domains = [
  { id: "domain-cs", code: "cs", name: "Informática", description: "", publishedRouteCount: 0, draftRouteCount: 0, conceptCount: 0, lastUpdatedAt: null, knowledgeSpace: { code: "computer-science", name: "Computer Science" } },
  { id: "domain-sec", code: "sec", name: "Ciberseguridad", description: "", publishedRouteCount: 0, draftRouteCount: 0, conceptCount: 0, lastUpdatedAt: null, knowledgeSpace: { code: "computer-science", name: "Computer Science" } },
];

describe("AppHeader: selector de rutas", () => {
  it("abre el login con cinco pulsaciones en la marca desde la portada", () => {
    render(
      <AppHeader
        route={{ view: "index" }}
        routesDomain="cs"
        domains={domains}
        knowledgeSpaces={[]}
        knowledgeSpace="computer-science"
        onKnowledgeSpaceChanged={vi.fn()}
        user={null}
        onSignedIn={vi.fn()}
        onSignedOut={vi.fn()}
      />,
    );

    const wordmark = screen.getByRole("link", { name: "Xpansive" });
    for (let tap = 0; tap < 4; tap += 1) fireEvent.click(wordmark);
    expect(screen.queryByRole("dialog", { name: "Iniciar sesión" })).not.toBeInTheDocument();
    fireEvent.click(wordmark);
    expect(screen.getByRole("dialog", { name: "Iniciar sesión" })).toBeVisible();
  });

  it("expone una navegación móvil accesible y la cierra al navegar", () => {
    const props = {
      routesDomain: "cs",
      domains,
      knowledgeSpaces: [],
      knowledgeSpace: "computer-science",
      onKnowledgeSpaceChanged: vi.fn(),
      user: null,
      onSignedIn: vi.fn(),
      onSignedOut: vi.fn(),
    };
    const { rerender } = render(<AppHeader {...props} route={{ view: "index" }} />);
    const toggle = screen.getByRole("button", { name: "Abrir navegación" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Cerrar navegación" })).toHaveAttribute("aria-expanded", "true");

    rerender(<AppHeader {...props} route={{ view: "map" }} />);
    expect(screen.getByRole("button", { name: "Abrir navegación" })).toHaveAttribute("aria-expanded", "false");
  });

  it("muestra Rutas de y permite cambiar entre dominios editoriales", () => {
    render(
      <AppHeader
        route={{ view: "routes", domain: "sec" }}
        routesDomain="sec"
        domains={domains}
        knowledgeSpaces={[{ id: "space-cs", code: "computer-science", name: "Computer Science", description: "" }]}
        knowledgeSpace="computer-science"
        onKnowledgeSpaceChanged={vi.fn()}
        user={null}
        onSignedIn={vi.fn()}
        onSignedOut={vi.fn()}
      />,
    );

    expect(screen.getByText("Rutas de")).toBeVisible();
    expect(screen.queryByRole("link", { name: "Buscar" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Buscar conocimiento" })).toBeVisible();
    expect(screen.getByRole("combobox", { name: "Espacio de conocimiento" })).toHaveValue("computer-science");
    const selector = screen.getByRole("combobox", { name: "Rutas de" });
    expect(selector).toHaveValue("sec");
    expect(screen.getByRole("option", { name: "Informática" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Ciberseguridad" })).toBeInTheDocument();

    fireEvent.change(selector, { target: { value: "cs" } });
    expect(window.location.pathname).toBe("/cs/rutas");
  });
});
