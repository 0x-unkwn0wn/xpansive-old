/**
 * El router propio.
 *
 * Se escribio a mano en vez de traer react-router, y esa decision solo se paga
 * si las rutas estan cubiertas: son la identidad publica del modelo
 * (`#/conceptos/tcp` es el slug estable de un concepto), asi que romperlas rompe
 * enlaces que la gente ya guardo.
 *
 * Lo que mas se protege aqui es la ida y vuelta: `parseHash(hrefFor(r))` tiene
 * que devolver `r`. Las dos funciones se editan por separado y es facil anadir
 * una ruta a una y olvidarla en la otra.
 *
 * Y desde la 0014, lo segundo que mas se protege es `legacyRedirect`: las URLs
 * con dominio (`#/cs/tcp`) siguen existiendo por ahi fuera y tienen que seguir
 * llevando a alguna parte.
 */
import { describe, expect, it } from "vitest";
import {
  hrefFor,
  isReservedSlug,
  legacyRedirect,
  legacyHashUrl,
  parseHash,
  parseUrl,
  type Route,
} from "../src/router.js";

const ROUTES: Route[] = [
  { view: "index" },
  { view: "search", q: "kubernetes" },
  { view: "learning-progress" },
  { view: "map" },
  // El mapa admite abrirse ya enfocado en un concepto: es como una ficha manda al
  // lector al grafo completo sin obligarle a buscar su nodo entre doscientos.
  { view: "map", focus: "tcp" },
  { view: "map", focus: "tcp", perspective: "dependencies" },
  { view: "users" },
  { view: "domains" },
  { view: "system-status" },
  { view: "profile" },
  { view: "proposals" },
  { view: "proposal", id: "0f8c1a2e-4b6d-4f21-9a3c-77b5e2d1c0aa" },
  { view: "article", slug: "tcp" },
  {
    view: "article",
    slug: "tcp",
    from: { domain: "sec", routeSlug: "analisis-de-trafico", position: 2 },
  },
  { view: "propose", kind: "create_concept", slug: null },
  { view: "propose", kind: "edit_concept", slug: "tcp" },
  { view: "propose", kind: "deprecate_concept", slug: "tcp" },
  { view: "propose", kind: "create_relation", slug: "tcp" },
  {
    view: "propose-relation",
    kind: "edit_relation",
    triple: { sourceSlug: "git", relationType: "uses", targetSlug: "sha-1" },
  },
  {
    view: "propose-relation",
    kind: "deprecate_relation",
    triple: { sourceSlug: "git", relationType: "uses", targetSlug: "sha-1" },
  },
  { view: "routes", domain: "cs" },
  { view: "area", domain: "cs" },
  { view: "route", domain: "cs", slug: "fundamentos-redes" },
  { view: "route", domain: "cs", slug: "fundamentos-redes", block: 2 },
  { view: "route-editor", domain: "cs", slug: null },
  { view: "route-editor", domain: "cs", slug: "fundamentos-redes" },
];

describe("router", () => {
  it.each(ROUTES)("da la vuelta entera: $view", (route) => {
    expect(parseUrl(hrefFor(route))).toEqual(route);
  });

  it("el conocimiento no cuelga de ningun dominio", () => {
    // Es la afirmacion del refactor puesta en la barra de direcciones: si un
    // concepto tuviera dominio en su URL, la URL seguiria diciendo que es suyo.
    expect(hrefFor({ view: "article", slug: "tcp" })).toBe("/conceptos/tcp");
    expect(hrefFor({ view: "map" })).toBe("/mapa");
    expect(hrefFor({ view: "index" })).toBe("/conceptos");
  });

  it("las rutas si son de un dominio, y lo llevan en la URL", () => {
    // Lo contrario tambien importa: una ruta SI pertenece a un area, y dos areas
    // pueden tener rutas distintas sobre los mismos conceptos.
    expect(hrefFor({ view: "routes", domain: "sec" })).toBe("/sec/rutas");
    expect(parseUrl("/sec/rutas/analisis")).toEqual({
      view: "route",
      domain: "sec",
      slug: "analisis",
    });
  });

  it("el area de admin sin seccion cae en usuarios", () => {
    expect(parseUrl("/admin")).toEqual({ view: "users" });
    expect(parseUrl("/admin/usuarios")).toEqual({ view: "users" });
    expect(parseUrl("/admin/dominios")).toEqual({ view: "domains" });
  });

  it("una seccion de admin desconocida no rompe: cae en usuarios", () => {
    expect(parseUrl("/admin/loquesea")).toEqual({ view: "users" });
  });

  it("una ruta publica desconocida muestra la pagina no encontrada", () => {
    expect(parseUrl("/esto-no-existe")).toEqual({
      view: "not-found",
      path: "/esto-no-existe",
    });
  });

  it("cae en el catalogo sin hash", () => {
    expect(parseUrl("")).toEqual({ view: "index" });
    expect(parseUrl("/")).toEqual({ view: "index" });
  });

  it("tolera la barra final y los segmentos vacios", () => {
    expect(parseUrl("/conceptos/tcp/")).toEqual({ view: "article", slug: "tcp" });
    expect(parseUrl("//conceptos//tcp")).toEqual({ view: "article", slug: "tcp" });
  });

  it("una accion desconocida se lee como el articulo del concepto", () => {
    // Preferible a una pantalla de error: el tercer segmento es opcional y una
    // URL a medias sigue llevando a algo util.
    expect(parseHash("#/conceptos/tcp/inventado")).toEqual({
      view: "article",
      slug: "tcp",
    });
  });

  it("nombra una arista por su trio, que se lee como la afirmacion", () => {
    expect(parseHash("#/relaciones/git/uses/sha-1/deprecar")).toEqual({
      view: "propose-relation",
      kind: "deprecate_relation",
      triple: { sourceSlug: "git", relationType: "uses", targetSlug: "sha-1" },
    });
  });

  it("no confunde una accion sobre concepto con una sobre arista", () => {
    // Antes solo las distinguia la longitud del path y estaban en el mismo
    // espacio; ahora ademas viven bajo prefijos distintos.
    expect(parseHash("#/conceptos/sha-1/deprecar")).toEqual({
      view: "propose",
      kind: "deprecate_concept",
      slug: "sha-1",
    });
  });

  it("una accion de arista desconocida no abre un formulario a ciegas", () => {
    expect(parseHash("#/relaciones/git/uses/sha-1/inventado").view).toBe("index");
  });

  it("el hilo de la ruta no cambia a que pagina se va", () => {
    // La query es contexto de navegacion, no identidad: quitarla de la barra
    // tiene que llevar exactamente al mismo sitio.
    const withTrail = parseHash(
      "#/conceptos/tcp?dominio=sec&ruta=analisis-de-trafico&bloque=2",
    );
    expect(withTrail.view).toBe("article");
    expect(withTrail).toMatchObject({
      slug: "tcp",
      from: { domain: "sec", position: 2 },
    });
  });

  it("el hilo lleva el dominio, porque la ruta si tiene uno", () => {
    // Sin el, volver de TCP a "la ruta de la que venia" no sabria a cual de las
    // varias que lo estudian.
    expect(
      parseHash("#/conceptos/tcp?dominio=sec&ruta=analisis&bloque=1"),
    ).toMatchObject({ from: { domain: "sec" } });
  });

  it("ignora un hilo a medias en vez de romper la pagina", () => {
    expect(parseHash("#/conceptos/tcp?ruta=fundamentos-redes")).toEqual({
      view: "article",
      slug: "tcp",
    });
    expect(parseHash("#/conceptos/tcp?bloque=0")).toEqual({
      view: "article",
      slug: "tcp",
    });
    expect(parseHash("#/cs/rutas/fundamentos-redes?bloque=x")).toEqual({
      view: "route",
      domain: "cs",
      slug: "fundamentos-redes",
    });
  });

  it("un bloque no es una pagina", () => {
    expect(parseHash("#/cs/rutas/fundamentos-redes/2").view).toBe("route");
    expect(parseHash("#/cs/rutas/fundamentos-redes/editar").view).toBe("route-editor");
  });

  it("declara reservado lo unico que cuelga de /conceptos y no es un slug", () => {
    // La lista se encogio con la 0014: mapa, propuestas, admin y perfil dejaron
    // de competir con los slugs al subir a la raiz.
    expect(isReservedSlug("nuevo")).toBe(true);
    expect(parseHash("#/conceptos/nuevo").view).toBe("propose");
    for (const slug of ["mapa", "propuestas", "rutas", "admin", "perfil", "tcp"]) {
      expect(isReservedSlug(slug)).toBe(false);
      expect(parseHash(`#/conceptos/${slug}`).view).toBe("article");
    }
  });
});

describe("las URLs con dominio siguen llevando a alguna parte", () => {
  it("un concepto pierde el prefijo, que es lo que el refactor afirma", () => {
    // No se conserva el dominio a proposito: TCP nunca fue de "cs", solo estaba
    // escrito asi.
    expect(legacyRedirect("#/cs/tcp")).toBe("#/conceptos/tcp");
    expect(legacyRedirect("#/sec/tcp")).toBe("#/conceptos/tcp");
    expect(legacyRedirect("#/cs/tcp/editar")).toBe("#/conceptos/tcp/editar");
  });

  it("traduce las secciones que subieron a la raiz", () => {
    expect(legacyRedirect("#/cs")).toBe("#/conceptos");
    expect(legacyRedirect("#/cs/mapa")).toBe("#/mapa");
    expect(legacyRedirect("#/cs/nuevo")).toBe("#/conceptos/nuevo");
    expect(legacyRedirect("#/cs/perfil")).toBe("#/perfil");
    expect(legacyRedirect("#/cs/propuestas")).toBe("#/propuestas");
    expect(legacyRedirect("#/cs/propuestas/abc")).toBe("#/propuestas/abc");
    expect(legacyRedirect("#/cs/admin/dominios")).toBe("#/admin/dominios");
  });

  it("traduce una arista a su prefijo nuevo", () => {
    expect(legacyRedirect("#/cs/git/uses/sha-1/deprecar")).toBe(
      "#/relaciones/git/uses/sha-1/deprecar",
    );
  });

  it("conserva la query, que es donde viaja el hilo de navegacion", () => {
    expect(legacyRedirect("#/cs/tcp?ruta=fundamentos-redes&bloque=2")).toBe(
      "#/conceptos/tcp?ruta=fundamentos-redes&bloque=2",
    );
  });

  it("no toca las rutas de aprendizaje: esas si son del dominio", () => {
    expect(legacyRedirect("#/cs/rutas")).toBeNull();
    expect(legacyRedirect("#/cs/rutas/fundamentos-redes")).toBeNull();
    expect(legacyRedirect("#/cs/rutas/nueva")).toBeNull();
  });

  it("no toca las URLs que ya son del espacio nuevo", () => {
    // Si las tocara, `useRoute` entraria en un bucle de redirecciones.
    for (const hash of [
      "#/conceptos",
      "#/conceptos/tcp",
      "#/mapa",
      "#/propuestas",
      "#/admin/usuarios",
      "#/perfil",
      "#/relaciones/git/uses/sha-1/deprecar",
      "",
      "#/",
    ]) {
      expect(legacyRedirect(hash)).toBeNull();
    }
  });

  it("lo que traduce cae siempre en una ruta valida", () => {
    // Redirigir a algo que parseHash no entienda seria cambiar un enlace roto
    // por otro mas dificil de diagnosticar.
    for (const legacy of [
      "#/cs",
      "#/cs/tcp",
      "#/cs/mapa",
      "#/cs/nuevo",
      "#/cs/perfil",
      "#/cs/propuestas",
      "#/cs/admin/dominios",
      "#/cs/tcp/editar",
      "#/cs/git/uses/sha-1/deprecar",
    ]) {
      const target = legacyRedirect(legacy);
      expect(target).not.toBeNull();
      expect(legacyRedirect(target!)).toBeNull();
      expect(parseHash(target!)).toBeDefined();
    }
  });
});

describe("compatibilidad con URLs hash publicadas", () => {
  it("convierte la ruta y su query sin crear una URL invalida", () => {
    expect(legacyHashUrl("/", "", "#/conceptos/system-call?lang=en")).toBe(
      "/conceptos/system-call?lang=en",
    );
  });

  it("conserva la query exterior y la del hash prevalece si repite una clave", () => {
    expect(legacyHashUrl("/", "?source=legacy&lang=es", "#/conceptos/system-call?lang=en")).toBe(
      "/conceptos/system-call?source=legacy&lang=en",
    );
  });

  it("no toca anclas legitimas ni URLs que ya usan History API", () => {
    expect(legacyHashUrl("/conceptos/tcp", "", "#evidencia")).toBeNull();
    expect(legacyHashUrl("/conceptos/tcp", "", "")).toBeNull();
  });
});
