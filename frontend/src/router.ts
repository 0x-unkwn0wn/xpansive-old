/**
 * Router minimo sobre History API.
 *
 * A mano y no con react-router porque el MVP tiene pocas rutas y la regla del
 * proyecto es no meter dependencias que no se paguen. El servidor de produccion
 * devuelve index.html para rutas que no
 * son archivos ni /api; Vite hace el mismo fallback durante el desarrollo.
 *
 * **El espacio de URLs cambio con la 0014, y el cambio dice lo mismo que el
 * refactor.** Antes todo colgaba de un dominio (`#/cs/tcp`, `#/cs/mapa`), lo que
 * afirmaba que TCP era de informatica. Ahora hay dos familias:
 *
 *   #/conceptos, #/conceptos/tcp, #/mapa, #/propuestas, #/admin, #/perfil
 *       el conocimiento, que no es de nadie
 *
 *   #/cs/rutas, #/cs/rutas/fundamentos-redes
 *       lo unico que sigue siendo de un dominio: sus rutas
 *
 * Las URLs viejas no se rompen: `legacyRedirect` las traduce (ver abajo). Es
 * deuda temporal a proposito, y esta acotada a una funcion.
 *
 * Un bloque NO es una pagina: se lee dentro de la ruta. Por eso solo aparece en
 * la query del hash (`?bloque=2`), que nunca elige pagina — lleva el hilo de
 * navegacion hasta la ficha de un concepto y marca a que bloque volver.
 */
import { useEffect, useState } from "react";
import { prefetchPublicHref } from "./api/client.js";

/**
 * De que bloque de que ruta se venia.
 *
 * Viaja como query del hash (`#/conceptos/tcp?ruta=fundamentos-redes&bloque=2`)
 * y no como segmento, porque la URL canonica de un concepto tiene que seguir
 * siendo `#/conceptos/tcp`: esto es de donde vienes, no lo que estas mirando.
 * Quitarlo de la barra no cambia la pagina, solo pierde el hilo.
 *
 * Lleva `domain` porque una ruta si es de un dominio y la vuelta tiene que saber
 * a cual: desde que un concepto se estudia en varias, el hilo es lo unico que
 * dice por cual se llego.
 */
export interface BlockContext {
  domain: string;
  routeSlug: string;
  position: number;
}

export type Route =
  /** El catalogo entero. Ya no hay un indice por dominio. */
  | { view: "index" }
  | { view: "search"; q: string }
  | { view: "learning-progress" }
  | { view: "not-found"; path: string }
  /**
   * El mapa, opcionalmente ya enfocado en un concepto y con una perspectiva
   * puesta. Van en la query y no en el path porque `/mapa` sigue siendo la URL
   * canonica del mapa: el foco es un estado de la vista, no otra pagina.
   */
  | { view: "map"; focus?: string; perspective?: string }
  | { view: "proposals" }
  | { view: "proposal"; id: string }
  | { view: "users" }
  | { view: "domains" }
  | { view: "system-status" }
  | { view: "translation-review" }
  | { view: "profile" }
  | { view: "article"; slug: string; from?: BlockContext }
  | { view: "propose"; kind: ConceptProposeKind; slug: string | null }
  | { view: "propose-relation"; kind: RelationProposeKind; triple: RelationTriple }
  | { view: "area"; domain: string }
  /** Las rutas siguen colgando de un dominio: son lo que un area organiza. */
  | { view: "routes"; domain: string }
  | { view: "route"; domain: string; slug: string; block?: number }
  | { view: "route-editor"; domain: string; slug: string | null };

/** Propuestas que actuan sobre un concepto, identificado por su slug. */
export type ConceptProposeKind =
  | "create_concept"
  | "edit_concept"
  | "deprecate_concept"
  | "create_relation";

/**
 * Propuestas que actuan sobre una arista. Van en una ruta aparte porque se
 * nombran de otra manera, no por capricho: una relacion NO tiene slug.
 *
 * Los extremos no se editan (son el sujeto de la afirmacion; cambiarlos hace
 * otra afirmacion distinta), asi que sobre una arista solo caben estas dos.
 */
export type RelationProposeKind = "edit_relation" | "deprecate_relation";

export type ProposeKind = ConceptProposeKind | RelationProposeKind;

/**
 * Como se nombra una arista: por su trio, igual que en la API. Copiar un UUID a
 * la barra de direcciones es incomodo, y `#/relaciones/git/uses/sha-1/deprecar`
 * se lee como lo que es — la afirmacion que se quiere retirar.
 */
export interface RelationTriple {
  sourceSlug: string;
  relationType: string;
  targetSlug: string;
}

/** Dominio al que se vuelve cuando una vista necesita uno y la URL no lo trae. */
export const DEFAULT_DOMAIN = "cs";

/**
 * Segmentos que abren su propia seccion y por tanto no pueden ser el slug de un
 * concepto. La lista se encogio con la 0014: `mapa`, `propuestas`, `admin` y
 * `perfil` dejaron de competir con los slugs al subir a la raiz, y ahora lo
 * unico que cuelga de `#/conceptos/` es `nuevo`.
 */
const RESERVED = new Set(["nuevo"]);

/** Primeros segmentos que pertenecen al espacio nuevo, no a un dominio. */
const TOP_LEVEL = new Set([
  "conceptos",
  "mapa",
  "propuestas",
  "relaciones",
  "admin",
  "perfil",
  "areas",
  "buscar",
  "mi-aprendizaje",
]);

/** Ultimo segmento de una ruta de arista -> tipo de propuesta. */
const RELATION_ACTIONS: Record<string, RelationProposeKind> = {
  deprecar: "deprecate_relation",
  reclasificar: "edit_relation",
};

/** Acciones que cuelgan del slug de un concepto. */
const CONCEPT_ACTIONS: Record<string, ConceptProposeKind> = {
  editar: "edit_concept",
  deprecar: "deprecate_concept",
  conectar: "create_relation",
};

function parsePosition(raw: string | null): number | undefined {
  if (raw === null) return undefined;
  const value = Number(raw);
  return Number.isInteger(value) && value >= 1 ? value : undefined;
}

function parseBlockContext(params: URLSearchParams): BlockContext | undefined {
  const routeSlug = params.get("ruta");
  const domain = params.get("dominio");
  const position = parsePosition(params.get("bloque"));
  if (routeSlug === null || routeSlug === "" || position === undefined) return undefined;
  return { domain: domain !== null && domain !== "" ? domain : DEFAULT_DOMAIN, routeSlug, position };
}

/**
 * Traduce una URL del espacio anterior al nuevo, o devuelve null si ya es del
 * nuevo.
 *
 * Existe porque los enlaces a `#/cs/tcp` estan repartidos por fuera de la
 * aplicacion y romperlos seria cobrarle al lector un refactor que no pidio. El
 * criterio es estructural y no necesita conocer los codigos de dominio: si el
 * primer segmento no es de la raiz nueva y el segundo no es `rutas`, la URL es
 * vieja y lo que sobra es el prefijo.
 *
 * Deliberadamente NO se conserva el dominio al traducir: mandar `#/cs/tcp` a
 * `#/conceptos/tcp` es exactamente lo que el refactor afirma — el concepto no
 * era de "cs", solo estaba escrito asi.
 */
export function legacyRedirect(url: string): string | null {
  const prefix = url.startsWith("#") ? "#/" : "/";
  const [path = "", query = ""] = url.replace(/^#?\/?/, "").split("?");
  const parts = path.split("/").filter(Boolean);
  const suffix = query === "" ? "" : `?${query}`;

  if (parts.length === 0) return null;
  if (TOP_LEVEL.has(parts[0]!)) return null;

  // `#/cs` a secas: era el indice del dominio, que ahora es el catalogo.
  if (parts.length === 1) return `${prefix}conceptos`;

  // `#/cs/rutas/...` sigue siendo valida tal cual: las rutas si son del dominio.
  if (parts[1] === "rutas") return null;

  const rest = parts.slice(1);

  if (rest[0] === "mapa") return `${prefix}mapa`;
  if (rest[0] === "perfil") return `${prefix}perfil`;
  if (rest[0] === "nuevo") return `${prefix}conceptos/nuevo`;
  if (rest[0] === "admin") return `${prefix}${rest.join("/")}`;
  if (rest[0] === "propuestas") return `${prefix}${rest.join("/")}`;

  // `#/cs/git/uses/sha-1/deprecar` -> `#/relaciones/git/uses/sha-1/deprecar`
  if (rest.length === 4 && RELATION_ACTIONS[rest[3]!] !== undefined) {
    return `${prefix}relaciones/${rest.join("/")}${suffix}`;
  }

  // `#/cs/tcp`, `#/cs/tcp/editar`
  return `${prefix}conceptos/${rest.join("/")}${suffix}`;
}

export function parseUrl(url: string): Route {
  const [path = "", query = ""] = url.replace(/^#?\/?/, "").split("?");
  const params = new URLSearchParams(query);
  const parts = path.split("/").filter(Boolean);
  const head = parts[0];

  if (head === undefined) return { view: "index" };
  if (head === "buscar") return { view: "search", q: params.get("q") ?? "" };
  if (head === "mi-aprendizaje") return { view: "learning-progress" };

  if (head === "mapa") {
    const focus = params.get("concepto");
    const perspective = params.get("perspectiva");
    return {
      view: "map",
      ...(focus !== null && focus !== "" ? { focus } : {}),
      ...(perspective !== null && perspective !== "" ? { perspective } : {}),
    };
  }
  if (head === "perfil") return { view: "profile" };
  if (head === "areas" && parts[1] !== undefined) return { view: "area", domain: parts[1] };

  if (head === "propuestas") {
    return parts[1] === undefined
      ? { view: "proposals" }
      : { view: "proposal", id: parts[1] };
  }

  // El area de admin tiene secciones. `#/admin` a secas cae en usuarios, que es
  // la que ya existia; una seccion desconocida cae ahi tambien en vez de romper.
  if (head === "admin") {
    if (parts[1] === "dominios") return { view: "domains" };
    if (parts[1] === "estado") return { view: "system-status" };
    if (parts[1] === "traducciones") return { view: "translation-review" };
    return { view: "users" };
  }

  if (head === "relaciones") {
    const kind = parts.length === 5 ? RELATION_ACTIONS[parts[4]!] : undefined;
    if (kind !== undefined) {
      return {
        view: "propose-relation",
        kind,
        triple: {
          sourceSlug: parts[1]!,
          relationType: parts[2]!,
          targetSlug: parts[3]!,
        },
      };
    }
    // Un trio sin accion valida no abre ningun formulario: se cae al catalogo.
    return { view: "index" };
  }

  if (head === "conceptos") {
    const slug = parts[1];
    if (slug === undefined) return { view: "index" };
    if (slug === "nuevo") {
      return { view: "propose", kind: "create_concept", slug: null };
    }

    const action = parts[2] === undefined ? undefined : CONCEPT_ACTIONS[parts[2]];
    if (action !== undefined) return { view: "propose", kind: action, slug };

    const from = parseBlockContext(params);
    return { view: "article", slug, ...(from !== undefined ? { from } : {}) };
  }

  // Lo unico que queda colgando de un dominio.
  if (parts[1] === "rutas") {
    const domain = head;
    if (parts[2] === "nueva") return { view: "route-editor", domain, slug: null };
    if (parts[3] === "editar") {
      return { view: "route-editor", domain, slug: parts[2] ?? null };
    }
    if (parts[2] === undefined) return { view: "routes", domain };
    const block = parsePosition(params.get("bloque"));
    return {
      view: "route",
      domain,
      slug: parts[2]!,
      ...(block !== undefined ? { block } : {}),
    };
  }

  // Cualquier otra cosa es una URL del espacio anterior que nadie tradujo, o
  // basura. El catalogo es el sitio menos malo para dejar a alguien.
  return { view: "not-found", path: `/${parts.join("/")}` };
}

/** Alias temporal para consumidores que aun nombren el formato anterior. */
export const parseHash = parseUrl;

export function hrefFor(route: Route): string {
  switch (route.view) {
    case "index":
      return "/conceptos";
    case "search": return route.q === "" ? "/buscar" : `/buscar?q=${encodeURIComponent(route.q)}`;
    case "learning-progress": return "/mi-aprendizaje";
    case "not-found":
      return route.path;
    case "map": {
      const params = new URLSearchParams();
      if (route.focus !== undefined) params.set("concepto", route.focus);
      // "all" es el estado por defecto y no se escribe: una URL no deberia llevar
      // parametros que no cambian nada.
      if (route.perspective !== undefined && route.perspective !== "all") {
        params.set("perspectiva", route.perspective);
      }
      return params.size === 0 ? "/mapa" : `/mapa?${params}`;
    }
    case "proposals":
      return "/propuestas";
    case "proposal":
      return `/propuestas/${route.id}`;
    case "users":
      return "/admin/usuarios";
    case "domains":
      return "/admin/dominios";
    case "system-status":
      return "/admin/estado";
    case "translation-review":
      return "/admin/traducciones";
    case "profile":
      return "/perfil";
    case "article":
      return route.from === undefined
        ? `/conceptos/${route.slug}`
        : `/conceptos/${route.slug}?${new URLSearchParams({
            dominio: route.from.domain,
            ruta: route.from.routeSlug,
            bloque: String(route.from.position),
          })}`;
    case "propose":
      if (route.kind === "create_concept") return "/conceptos/nuevo";
      if (route.kind === "edit_concept") return `/conceptos/${route.slug}/editar`;
      if (route.kind === "deprecate_concept") return `/conceptos/${route.slug}/deprecar`;
      return `/conceptos/${route.slug}/conectar`;
    case "propose-relation": {
      const { sourceSlug, relationType, targetSlug } = route.triple;
      const action = route.kind === "edit_relation" ? "reclasificar" : "deprecar";
      return `/relaciones/${sourceSlug}/${relationType}/${targetSlug}/${action}`;
    }
    case "routes":
      return `/${route.domain}/rutas`;
    case "area":
      return `/areas/${route.domain}`;
    case "route":
      return route.block === undefined
        ? `/${route.domain}/rutas/${route.slug}`
        : `/${route.domain}/rutas/${route.slug}?bloque=${route.block}`;
    case "route-editor":
      return route.slug === null
        ? `/${route.domain}/rutas/nueva`
        : `/${route.domain}/rutas/${route.slug}/editar`;
  }
}

const NAVIGATION_EVENT = "xpansive:navigate";

function updatePublicUrlMetadata(): void {
  const canonical = `${window.location.origin}${window.location.pathname}`;
  document.querySelector<HTMLLinkElement>('link[rel="canonical"]')?.setAttribute("href", canonical);
  document.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.setAttribute("content", canonical);
}

export function navigate(route: Route, replace = false): void {
  const href = hrefFor(route);
  window.history[replace ? "replaceState" : "pushState"](null, "", href);
  window.dispatchEvent(new Event(NAVIGATION_EVENT));
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED.has(slug);
}

export function useRoute(): Route {
  const readLocation = () => parseUrl(`${window.location.pathname}${window.location.search}`);
  const [route, setRoute] = useState<Route>(readLocation);

  useEffect(() => {
    const read = (): void => {
      // La traduccion se hace aqui y no en parseUrl porque tiene que CAMBIAR la
      // barra: si solo se interpretara, la URL vieja seguiria en pantalla y se
      // volveria a copiar y compartir indefinidamente.
      const redirect = legacyRedirect(`${window.location.pathname}${window.location.search}`);
      if (redirect !== null) {
        window.history.replaceState(null, "", redirect);
        updatePublicUrlMetadata();
        setRoute(readLocation());
        return;
      }
      updatePublicUrlMetadata();
      setRoute(readLocation());
    };

    const followInternalLink = (event: MouseEvent): void => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement) || target.target !== "" || target.hasAttribute("download")) return;
      const url = new URL(target.href, window.location.href);
      if (url.origin !== window.location.origin || !url.pathname.startsWith("/")) return;
      event.preventDefault();
      window.history.pushState(null, "", `${url.pathname}${url.search}${url.hash}`);
      read();
    };

    const prefetchInternalLink = (event: Event): void => {
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      const url = new URL(target.href, window.location.href);
      if (url.origin !== window.location.origin) return;
      prefetchPublicHref(`${url.pathname}${url.search}`);
      if (url.pathname === "/mapa") {
        // El mapa es el único chunk de vista grande; se descarga durante la
        // intención de navegación en vez de después del clic.
        void import("./views/GraphMapView.js");
      }
    };

    read();
    window.addEventListener("popstate", read);
    window.addEventListener(NAVIGATION_EVENT, read);
    document.addEventListener("click", followInternalLink);
    document.addEventListener("pointerover", prefetchInternalLink, { passive: true });
    document.addEventListener("focusin", prefetchInternalLink);
    return () => {
      window.removeEventListener("popstate", read);
      window.removeEventListener(NAVIGATION_EVENT, read);
      document.removeEventListener("click", followInternalLink);
      document.removeEventListener("pointerover", prefetchInternalLink);
      document.removeEventListener("focusin", prefetchInternalLink);
    };
  }, []);

  return route;
}

/**
 * Convierte el formato historico /#/ruta antes de montar React. La query del
 * hash prevalece en claves repetidas y el resto de la query exterior se
 * conserva. Un hash que no empieza por / es un ancla y no se toca.
 */
export function legacyHashUrl(pathname: string, search: string, hash: string): string | null {
  void pathname;
  if (!hash.startsWith("#/")) return null;
  const legacy = new URL(hash.slice(1), "https://xpansive.invalid");
  const params = new URLSearchParams(search);
  legacy.searchParams.forEach((value, key) => params.set(key, value));
  const query = params.size === 0 ? "" : `?${params}`;
  return `${legacy.pathname}${query}`;
}

export function migrateLegacyHash(): string | null {
  const target = legacyHashUrl(window.location.pathname, window.location.search, window.location.hash);
  if (target !== null) window.history.replaceState(null, "", target);
  return target;
}
