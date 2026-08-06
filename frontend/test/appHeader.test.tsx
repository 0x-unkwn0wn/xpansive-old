import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AppHeader } from "../src/components/AppHeader.js";

const domains = [
  { id: "domain-cs", code: "cs", name: "Informatica", description: "", publishedRouteCount: 0, draftRouteCount: 0, conceptCount: 0, lastUpdatedAt: null, knowledgeSpace: { code: "computer-science", name: "Computer Science" } },
  { id: "domain-sec", code: "sec", name: "Ciberseguridad", description: "", publishedRouteCount: 0, draftRouteCount: 0, conceptCount: 0, lastUpdatedAt: null, knowledgeSpace: { code: "computer-science", name: "Computer Science" } },
];

describe("AppHeader: selector de rutas", () => {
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
    expect(screen.getByRole("combobox", { name: "Espacio de conocimiento" })).toHaveValue("computer-science");
    const selector = screen.getByRole("combobox", { name: "Rutas de" });
    expect(selector).toHaveValue("sec");
    expect(screen.getByRole("option", { name: "Informatica" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Ciberseguridad" })).toBeInTheDocument();

    fireEvent.change(selector, { target: { value: "cs" } });
    expect(window.location.pathname).toBe("/cs/rutas");
  });
});
