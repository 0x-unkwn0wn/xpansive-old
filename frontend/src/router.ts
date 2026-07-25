/**
 * Router minimo sobre el hash.
 *
 * A mano y no con react-router porque el MVP tiene tres rutas y la regla del
 * proyecto es no meter dependencias que no se paguen. Sobre el hash y no sobre
 * history para que recargar en /cs/tcp funcione sin configurar el servidor.
 *
 * Las rutas siguen la identidad publica del modelo: /cs/tcp es el slug estable
 * del concepto, que es fijo de por vida.
 */
import { useEffect, useState } from "react";

export type Route =
  | { view: "index"; domain: string }
  | { view: "map"; domain: string }
  | { view: "article"; domain: string; slug: string };

const DEFAULT_DOMAIN = "cs";

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const domain = parts[0] ?? DEFAULT_DOMAIN;

  if (parts.length <= 1) return { view: "index", domain };
  if (parts[1] === "mapa") return { view: "map", domain };
  return { view: "article", domain, slug: parts[1]! };
}

export function hrefFor(route: Route): string {
  switch (route.view) {
    case "index":
      return `#/${route.domain}`;
    case "map":
      return `#/${route.domain}/mapa`;
    case "article":
      return `#/${route.domain}/${route.slug}`;
  }
}

export function navigate(route: Route): void {
  window.location.hash = hrefFor(route);
}

export function useRoute(): Route {
  const [route, setRoute] = useState<Route>(() => parseHash(window.location.hash));

  useEffect(() => {
    const onChange = (): void => setRoute(parseHash(window.location.hash));
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);

  return route;
}
