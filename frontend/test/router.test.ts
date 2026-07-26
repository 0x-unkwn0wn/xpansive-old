/**
 * El router propio.
 *
 * Se escribio a mano en vez de traer react-router, y esa decision solo se paga
 * si las rutas estan cubiertas: son la identidad publica del modelo (`#/cs/tcp`
 * es el slug estable de un concepto), asi que romperlas rompe enlaces que la
 * gente ya guardo.
 *
 * Lo que mas se protege aqui es la ida y vuelta: `parseHash(hrefFor(r))` tiene
 * que devolver `r`. Las dos funciones se editan por separado y es facil anadir
 * una ruta a una y olvidarla en la otra.
 */
import { describe, expect, it } from "vitest";
import { hrefFor, isReservedSlug, parseHash, type Route } from "../src/router.js";

const ROUTES: Route[] = [
  { view: "index", domain: "cs" },
  { view: "map", domain: "cs" },
  { view: "proposals", domain: "cs" },
  { view: "proposal", domain: "cs", id: "0f8c1a2e-4b6d-4f21-9a3c-77b5e2d1c0aa" },
  { view: "article", domain: "cs", slug: "tcp" },
  { view: "propose", domain: "cs", kind: "create_concept", slug: null },
  { view: "propose", domain: "cs", kind: "edit_concept", slug: "tcp" },
  { view: "propose", domain: "cs", kind: "deprecate_concept", slug: "tcp" },
  { view: "propose", domain: "cs", kind: "create_relation", slug: "tcp" },
];

describe("router", () => {
  it.each(ROUTES)("da la vuelta entera: $view", (route) => {
    expect(parseHash(hrefFor(route))).toEqual(route);
  });

  it("cae en el dominio por defecto sin hash", () => {
    expect(parseHash("")).toEqual({ view: "index", domain: "cs" });
    expect(parseHash("#")).toEqual({ view: "index", domain: "cs" });
    expect(parseHash("#/")).toEqual({ view: "index", domain: "cs" });
  });

  it("tolera la barra final y los segmentos vacios", () => {
    expect(parseHash("#/cs/tcp/")).toEqual({ view: "article", domain: "cs", slug: "tcp" });
    expect(parseHash("#//cs//mapa")).toEqual({ view: "map", domain: "cs" });
  });

  it("no supone que el dominio sea cs", () => {
    // El motor no sabe que existe la informatica, y el router tampoco deberia:
    // un dominio nuevo tiene que funcionar sin tocar nada.
    expect(parseHash("#/bio/mitocondria")).toEqual({
      view: "article",
      domain: "bio",
      slug: "mitocondria",
    });
  });

  it("una accion desconocida se lee como el articulo del concepto", () => {
    // Preferible a una pantalla de error: el tercer segmento es opcional y una
    // URL a medias sigue llevando a algo util.
    expect(parseHash("#/cs/tcp/inventado")).toEqual({
      view: "article",
      domain: "cs",
      slug: "tcp",
    });
  });

  it("declara reservados los segmentos que no son slugs", () => {
    // Limitacion conocida del router: un concepto con uno de estos slugs no
    // seria alcanzable. Si algun dia se siembra uno, este test lo caza.
    for (const slug of ["mapa", "propuestas", "nuevo"]) {
      expect(isReservedSlug(slug)).toBe(true);
      expect(parseHash(`#/cs/${slug}`).view).not.toBe("article");
    }
    expect(isReservedSlug("tcp")).toBe(false);
  });
});
