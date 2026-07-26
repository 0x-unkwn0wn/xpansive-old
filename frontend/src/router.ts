/**
 * Router minimo sobre el hash.
 *
 * A mano y no con react-router porque el MVP tiene pocas rutas y la regla del
 * proyecto es no meter dependencias que no se paguen. Sobre el hash y no sobre
 * history para que recargar en /cs/tcp funcione sin configurar el servidor.
 *
 * Las rutas siguen la identidad publica del modelo: /cs/tcp es el slug estable
 * de un concepto, fijo de por vida, y una arista se nombra por su trio
 * (/cs/git/uses/sha-1), que es como se nombra tambien en la API.
 *
 * Limitacion conocida: `mapa`, `propuestas` y `nuevo` son segmentos reservados,
 * asi que un concepto con uno de esos slugs no seria alcanzable. Con un dominio
 * en castellano tecnico no ha pasado; si algun dia estorba, la salida es
 * prefijar las rutas que no son de concepto.
 */
import { useEffect, useState } from "react";

export type Route =
  | { view: "index"; domain: string }
  | { view: "map"; domain: string }
  | { view: "proposals"; domain: string }
  | { view: "proposal"; domain: string; id: string }
  | { view: "article"; domain: string; slug: string }
  | { view: "propose"; domain: string; kind: ConceptProposeKind; slug: string | null }
  | {
      view: "propose-relation";
      domain: string;
      kind: RelationProposeKind;
      triple: RelationTriple;
    };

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
 * la barra de direcciones es incomodo, y `#/cs/git/uses/sha-1/deprecar` se lee
 * como lo que es — la afirmacion que se quiere retirar.
 */
export interface RelationTriple {
  sourceSlug: string;
  relationType: string;
  targetSlug: string;
}

const DEFAULT_DOMAIN = "cs";

const RESERVED = new Set(["mapa", "propuestas", "nuevo"]);

/** Ultimo segmento de una ruta de arista -> tipo de propuesta. */
const RELATION_ACTIONS: Record<string, RelationProposeKind> = {
  deprecar: "deprecate_relation",
  reclasificar: "edit_relation",
};

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean);
  const domain = parts[0] ?? DEFAULT_DOMAIN;

  if (parts.length <= 1) return { view: "index", domain };

  // Arista: #/cs/git/uses/sha-1/deprecar. Se distingue por la longitud, asi que
  // no hace falta reservar otro segmento ni robarle un slug a los conceptos.
  if (parts.length === 5) {
    const kind = RELATION_ACTIONS[parts[4]!];
    if (kind !== undefined) {
      return {
        view: "propose-relation",
        domain,
        kind,
        triple: {
          sourceSlug: parts[1]!,
          relationType: parts[2]!,
          targetSlug: parts[3]!,
        },
      };
    }
  }

  const second = parts[1]!;

  if (second === "mapa") return { view: "map", domain };
  if (second === "nuevo") {
    return { view: "propose", domain, kind: "create_concept", slug: null };
  }
  if (second === "propuestas") {
    return parts[2] === undefined
      ? { view: "proposals", domain }
      : { view: "proposal", domain, id: parts[2] };
  }

  const action = parts[2];
  if (action === "editar") {
    return { view: "propose", domain, kind: "edit_concept", slug: second };
  }
  if (action === "deprecar") {
    return { view: "propose", domain, kind: "deprecate_concept", slug: second };
  }
  if (action === "conectar") {
    return { view: "propose", domain, kind: "create_relation", slug: second };
  }

  return { view: "article", domain, slug: second };
}

export function hrefFor(route: Route): string {
  switch (route.view) {
    case "index":
      return `#/${route.domain}`;
    case "map":
      return `#/${route.domain}/mapa`;
    case "proposals":
      return `#/${route.domain}/propuestas`;
    case "proposal":
      return `#/${route.domain}/propuestas/${route.id}`;
    case "article":
      return `#/${route.domain}/${route.slug}`;
    case "propose":
      if (route.kind === "create_concept") return `#/${route.domain}/nuevo`;
      if (route.kind === "edit_concept") return `#/${route.domain}/${route.slug}/editar`;
      if (route.kind === "deprecate_concept") {
        return `#/${route.domain}/${route.slug}/deprecar`;
      }
      return `#/${route.domain}/${route.slug}/conectar`;
    case "propose-relation": {
      const { sourceSlug, relationType, targetSlug } = route.triple;
      const action = route.kind === "edit_relation" ? "reclasificar" : "deprecar";
      return `#/${route.domain}/${sourceSlug}/${relationType}/${targetSlug}/${action}`;
    }
  }
}

export function navigate(route: Route): void {
  window.location.hash = hrefFor(route);
}

export function isReservedSlug(slug: string): boolean {
  return RESERVED.has(slug);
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
