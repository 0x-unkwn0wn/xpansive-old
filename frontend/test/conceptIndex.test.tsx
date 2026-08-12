import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ConceptIndex } from "../src/components/ConceptIndex.js";
import { I18nProvider } from "../src/i18n.js";

vi.mock("../src/api/client.js", () => ({
  api: { concepts: vi.fn().mockResolvedValue({ items: [] }) },
  describeError: (cause: unknown) => String(cause),
}));

const domains = [
  { id: "domain-cs", code: "cs", name: "Informática", description: "", publishedRouteCount: 0, draftRouteCount: 0, conceptCount: 0, lastUpdatedAt: null, knowledgeSpace: { code: "computer-science", name: "Computer Science" } },
  { id: "domain-sec", code: "sec", name: "Ciberseguridad", description: "", publishedRouteCount: 0, draftRouteCount: 0, conceptCount: 0, lastUpdatedAt: null, knowledgeSpace: { code: "computer-science", name: "Computer Science" } },
];

describe("ConceptIndex", () => {
  beforeEach(() => window.localStorage.clear());

  it("localiza al inglés las áreas del selector lateral", () => {
    window.localStorage.setItem("phoenix.locale", "en");
    render(
      <I18nProvider>
        <ConceptIndex
          activeSlug={null}
          canEdit={false}
          collapsed={false}
          onToggle={vi.fn()}
          domains={domains}
          knowledgeSpace="computer-science"
        />
      </I18nProvider>,
    );

    expect(screen.getByRole("option", { name: "Computer science" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Cybersecurity" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Informática" })).not.toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Ciberseguridad" })).not.toBeInTheDocument();
  });
});
