import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { migrateLegacyHash, navigate, useRoute } from "../src/router.js";

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("router con History API", () => {
  it("migra /#/ antes de montar sin recargar ni dejar el hash", () => {
    window.history.replaceState(null, "", "/?source=legacy#/conceptos/system-call?lang=en");
    expect(migrateLegacyHash()).toBe("/conceptos/system-call?source=legacy&lang=en");
    expect(`${window.location.pathname}${window.location.search}${window.location.hash}`).toBe(
      "/conceptos/system-call?source=legacy&lang=en",
    );
  });

  it("navega internamente y responde a popstate", () => {
    window.history.replaceState(null, "", "/conceptos");
    const { result } = renderHook(() => useRoute());
    expect(result.current).toEqual({ view: "index" });

    act(() => navigate({ view: "article", slug: "system-call" }));
    expect(result.current).toEqual({ view: "article", slug: "system-call" });
    expect(window.location.pathname).toBe("/conceptos/system-call");

    act(() => {
      window.history.replaceState(null, "", "/cs/rutas/fundamentos-redes");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(result.current).toEqual({
      view: "route",
      domain: "cs",
      slug: "fundamentos-redes",
    });
  });

  it("intercepta enlaces internos pero conserva anclas", () => {
    window.history.replaceState(null, "", "/conceptos");
    const { result } = renderHook(() => useRoute());
    const link = document.createElement("a");
    link.href = "/areas/computer-science";
    document.body.append(link);

    act(() => link.click());
    expect(result.current).toEqual({ view: "area", domain: "computer-science" });
    expect(window.location.pathname).toBe("/areas/computer-science");

    const anchor = document.createElement("a");
    anchor.href = "#evidencia";
    document.body.append(anchor);
    act(() => anchor.click());
    expect(window.location.hash).toBe("#evidencia");
  });
});
