import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { HeaderSearch } from "../src/components/HeaderSearch.js";

const search = vi.fn();
vi.mock("../src/api/client.js", () => ({ api: { search: (...args: unknown[]) => search(...args) } }));

describe("HeaderSearch", () => {
  beforeEach(() => {
    search.mockReset();
    search.mockResolvedValue({ items: [{ id: "concept-1", slug: "kubernetes", title: "Kubernetes", summary: "Orquestación de contenedores.", knowledgeSpace: { code: "computer-science", name: "Computer Science" }, areas: [], contentLocale: "es", translationFallback: false }] });
  });

  it("abre con la lupa y muestra resultados rápidos", async () => {
    render(<HeaderSearch knowledgeSpace="computer-science" />);
    fireEvent.click(screen.getByRole("button", { name: "Buscar conocimiento" }));
    const input = screen.getByRole("searchbox", { name: "Buscar conocimiento" });
    expect(input).toHaveFocus();
    fireEvent.change(input, { target: { value: "kubernetes" } });

    expect(await screen.findByRole("link", { name: /Kubernetes/ })).toHaveAttribute("href", "/conceptos/kubernetes");
    expect(search).toHaveBeenCalledWith("kubernetes", { space: "computer-science" });
  });

  it("se abre con la barra y se cierra con Escape", async () => {
    render(<HeaderSearch knowledgeSpace="computer-science" />);
    fireEvent.keyDown(window, { key: "/" });
    expect(screen.getByRole("searchbox", { name: "Buscar conocimiento" })).toHaveFocus();
    fireEvent.keyDown(window, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("searchbox", { name: "Buscar conocimiento" })).not.toBeInTheDocument());
  });
});
