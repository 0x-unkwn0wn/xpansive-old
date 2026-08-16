/**
 * Lo que la interfaz sabe sobre el significado de una relacion. **Un solo sitio.**
 *
 * La semantica (grupo, direccion, peso, prioridad) NO se decide aqui: la publica el
 * backend en `/relation-types` desde la 0028, y aqui solo se traduce a titulos,
 * agrupaciones y frases. La division importa: si este fichero tuviera su propia
 * tabla `{ requires: "dependency" }`, la primera vez que el backend cambiara la de
 * un tipo la interfaz seguiria agrupandolo como antes, sin error y sin aviso.
 *
 * Lo que si vive aqui, porque es interfaz y no modelo:
 *
 *  - los titulos de cada grupo y su orden de lectura;
 *  - las perspectivas del mapa y como se leen;
 *  - los verbos ingleses de cada tipo (el `label` de la base esta en castellano);
 *  - las plantillas de la frase derivada.
 *
 * Y nada mas: ningun componente vuelve a preguntar por un codigo concreto.
 */
import type { Locale } from "./i18n.js";
import type { AdjacentRelation, GraphPerspective, RelationSemanticGroup, StructuralRole } from "./api/types.js";
import { styleFor, type RelationStyle, type RelationStyleMap } from "./relationStyle.js";

/**
 * Orden de lectura de los grupos.
 *
 * No es alfabetico ni el de la base: es el orden en que una ficha se entiende.
 * Primero lo que ES (equivalencias y arquitectura), luego lo que NECESITA
 * (dependencias), luego lo que HACE (efectos), y al final lo que lo situa frente a
 * otros (comparaciones y sucesion). El resto cae en "otras", que es lo que evita
 * que un tipo nuevo desaparezca de la pantalla por no estar en esta lista.
 */
export const RELATION_GROUP_ORDER: readonly RelationSemanticGroup[] = [
  "equivalence",
  "architecture",
  "dependency",
  "effect",
  "sequence",
  "comparison",
  "other",
];

const GROUP_COPY = {
  es: {
    equivalence: { title: "Equivalencias", hint: "Otras fichas que nombran practicamente lo mismo." },
    architecture: { title: "Arquitectura", hint: "De que forma parte, que implementa y que expone." },
    dependency: { title: "Dependencias", hint: "Que necesita para funcionar y sobre que se ejecuta." },
    effect: { title: "Efectos y responsabilidades", hint: "Que produce y que protege." },
    sequence: { title: "Sucesion", hint: "Que vino antes y que vino despues." },
    comparison: { title: "Comparaciones", hint: "Frente a que se elige o con que se contrasta." },
    other: { title: "Otras conexiones", hint: "Relaciones sin grupo declarado." },
  },
  en: {
    equivalence: { title: "Equivalents", hint: "Other pages naming practically the same thing." },
    architecture: { title: "Architecture", hint: "What it is part of, implements and exposes." },
    dependency: { title: "Dependencies", hint: "What it needs to work and what it runs on." },
    effect: { title: "Effects and responsibilities", hint: "What it produces and what it protects." },
    sequence: { title: "Succession", hint: "What came before and what came after." },
    comparison: { title: "Comparisons", hint: "What it is chosen against or contrasted with." },
    other: { title: "Other connections", hint: "Relationships with no declared group." },
  },
} as const;

export function groupTitle(group: RelationSemanticGroup, locale: Locale): string {
  return (GROUP_COPY[locale] as Record<string, { title: string; hint: string }>)[group]?.title ?? group;
}

export function groupHint(group: RelationSemanticGroup, locale: Locale): string {
  return (GROUP_COPY[locale] as Record<string, { title: string; hint: string }>)[group]?.hint ?? "";
}

/**
 * Verbos ingleses por tipo, en las dos direcciones.
 *
 * `relation_type.label` esta en castellano y una traduccion por tipo no cabe en el
 * modelo de traducciones, que cubre CONTENIDO (conceptos y rutas) y no vocabulario
 * del motor. Vive aqui, que es donde se pinta.
 */
const ENGLISH_VERBS: Record<string, readonly [string, string]> = {
  alternative_to: ["is an alternative to", "is an alternative to"],
  compares_with: ["compares with", "compares with"],
  encapsulated_by: ["is encapsulated by", "encapsulates"],
  encapsulates: ["encapsulates", "is encapsulated by"],
  equivalent_to: ["is equivalent to", "is equivalent to"],
  exposed_by: ["is exposed by", "exposes"],
  exposes: ["exposes", "is exposed by"],
  hosts: ["hosts", "is hosted by"],
  implements: ["implements", "is implemented by"],
  part_of: ["is part of", "contains"],
  preceded_by: ["is preceded by", "precedes"],
  produced_by: ["is produced by", "produces"],
  produces: ["produces", "is produced by"],
  required_by: ["is required by", "requires"],
  requires: ["requires", "is required by"],
  runs_on: ["runs on", "runs"],
  secured_by: ["is secured by", "secures"],
  secures: ["secures", "is secured by"],
  succeeds: ["succeeds", "is succeeded by"],
  uses: ["uses", "is used by"],
};

/**
 * El verbo con el que se lee una arista desde uno de sus extremos.
 *
 * En una arista entrante el verbo correcto es el del tipo INVERSO, que es
 * exactamente para lo que existe `inverse_type_id`. Si el tipo no declara inversa,
 * se marca la direccion con una flecha en vez de mentir con el verbo directo.
 */
export function relationVerb(
  style: RelationStyle,
  outgoing: boolean,
  locale: Locale,
): string {
  const english = ENGLISH_VERBS[style.code];
  if (locale === "en" && english !== undefined) return english[outgoing ? 0 : 1];
  if (outgoing) return style.label;
  return style.inverseLabel ?? `← ${style.label}`;
}

export interface ConnectionGroup {
  group: RelationSemanticGroup;
  relations: AdjacentRelation[];
}

/**
 * Agrupa las aristas de una ficha por SIGNIFICADO, no por tipo.
 *
 * Es lo que convierte dieciocho verbos en fila en cuatro o cinco bloques legibles.
 * Dentro de cada grupo se ordena por prioridad del tipo (la que declara el
 * backend), luego salientes antes que entrantes —se lee mejor "requiere X" antes
 * que "es requerido por Y"— y al final por nombre, para que el orden sea estable.
 */
export function groupConnections(
  relations: readonly AdjacentRelation[],
  styles: RelationStyleMap,
): ConnectionGroup[] {
  const buckets = new Map<RelationSemanticGroup, AdjacentRelation[]>();
  for (const relation of relations) {
    const group = styleFor(styles, relation.type.code).group;
    buckets.set(group, [...(buckets.get(group) ?? []), relation]);
  }

  const ordered: ConnectionGroup[] = [];
  for (const group of RELATION_GROUP_ORDER) {
    const items = buckets.get(group);
    if (items === undefined || items.length === 0) continue;
    ordered.push({
      group,
      relations: items.sort((a, b) => {
        const left = styleFor(styles, a.type.code);
        const right = styleFor(styles, b.type.code);
        return (
          left.priority - right.priority ||
          a.type.code.localeCompare(b.type.code) ||
          (a.direction === b.direction ? 0 : a.direction === "outgoing" ? -1 : 1) ||
          a.other.name.localeCompare(b.other.name)
        );
      }),
    });
  }
  for (const [group, items] of buckets) {
    if (RELATION_GROUP_ORDER.includes(group) || items.length === 0) continue;
    ordered.push({ group, relations: items.sort((a, b) => styleFor(styles, a.type.code).priority - styleFor(styles, b.type.code).priority) });
  }
  return ordered;
}

const PERSPECTIVE_COPY = {
  es: {
    all: "Todas",
    architecture: "Arquitectura",
    dependencies: "Dependencias",
    learning: "Aprendizaje",
    comparisons: "Comparaciones",
  },
  en: {
    all: "All",
    architecture: "Architecture",
    dependencies: "Dependencies",
    learning: "Learning",
    comparisons: "Comparisons",
  },
} as const;

export function perspectiveLabel(perspective: GraphPerspective, locale: Locale): string {
  return PERSPECTIVE_COPY[locale][perspective];
}

/**
 * Que tipos entran en una perspectiva, resuelto con la metadata del servidor.
 *
 * El mapa filtra en el cliente y no pidiendo otro grafo: cambiar de perspectiva no
 * debe perder el contexto ni esperar a la red, y la respuesta ya esta en memoria.
 */
export function typesInPerspective(
  styles: RelationStyleMap,
  perspective: GraphPerspective,
): Set<string> {
  const codes = new Set<string>();
  for (const style of styles.values()) {
    const included =
      perspective === "all" ||
      (perspective === "architecture" && style.group === "architecture") ||
      (perspective === "dependencies" &&
        style.structural &&
        (style.group === "dependency" || style.group === "architecture")) ||
      (perspective === "learning" && style.structural) ||
      (perspective === "comparisons" &&
        (style.group === "comparison" || style.group === "equivalence"));
    if (included) codes.add(style.code);
  }
  return codes;
}

const ROLE_COPY = {
  es: {
    foundational: { label: "Fundamental", hint: "Mucho se apoya en el y el apenas depende de nada." },
    connector: { label: "Puente entre áreas", hint: "Une partes del mapa que sin el quedarian sueltas." },
    hub: { label: "Muy conectado", hint: "Toca muchas otras piezas del catalogo." },
    specialized: { label: "Especializado", hint: "Pocas conexiones: es una pieza concreta." },
    peripheral: { label: "Sin conectar", hint: "Todavia no tiene ninguna relacion publicada." },
  },
  en: {
    foundational: { label: "Foundational", hint: "Much builds on it; it depends on almost nothing." },
    connector: { label: "Bridge between areas", hint: "Joins parts of the map that would otherwise be separate." },
    hub: { label: "Highly connected", hint: "Touches many other pieces of the catalog." },
    specialized: { label: "Specialized", hint: "Few connections: it is a specific piece." },
    peripheral: { label: "Unconnected", hint: "It has no published relationships yet." },
  },
} as const;

export function roleLabel(role: StructuralRole, locale: Locale): string {
  return ROLE_COPY[locale][role].label;
}

export function roleHint(role: StructuralRole, locale: Locale): string {
  return ROLE_COPY[locale][role].hint;
}

/**
 * La distancia al fundamento, en palabras.
 *
 * Se dice en SALTOS y no como "nivel 3 de 5", porque saltos es lo que se mide.
 * Convertirlo en una escala pedagogica seria inventar una precision que el grafo no
 * respalda: que Docker este a tres saltos del kernel no dice cuanto cuesta.
 */
export function foundationLabel(
  foundation: { level: number | null; isFoundation: boolean; nearest: { name: string } | null },
  locale: Locale,
): string | null {
  if (foundation.isFoundation) {
    return locale === "en" ? "Foundation of its branch" : "Fundamento de su rama";
  }
  if (foundation.level === null) return null;
  const hops = foundation.level;
  if (locale === "en") {
    return `${hops} ${hops === 1 ? "hop" : "hops"} from ${foundation.nearest?.name ?? "a foundation"}`;
  }
  return `A ${hops} ${hops === 1 ? "salto" : "saltos"} de ${foundation.nearest?.name ?? "un fundamento"}`;
}

const FACTOR_COPY = {
  es: {
    direct: "conexion directa",
    sharedNeighbors: "vecinos en comun",
    sharedTypes: "tipos de relacion parecidos",
    sharedRoutes: "coinciden en rutas",
    sharedBlocks: "coinciden en un bloque",
    sharedDomains: "misma área",
    sameKind: "misma clasificacion",
    proximity: "cercania en el grafo",
  },
  en: {
    direct: "direct connection",
    sharedNeighbors: "shared neighbours",
    sharedTypes: "similar relationship types",
    sharedRoutes: "appear in the same paths",
    sharedBlocks: "appear in the same block",
    sharedDomains: "same area",
    sameKind: "same classification",
    proximity: "graph proximity",
  },
} as const;

export function affinityFactorLabel(factor: string, locale: Locale): string {
  const copy = FACTOR_COPY[locale] as Record<string, string | undefined>;
  return copy[factor] ?? factor;
}

/**
 * Frase determinista a partir de las aristas: "Docker se ejecuta sobre Kernel y
 * utiliza Namespaces y cgroups."
 *
 * Plantillas y nada mas: mismo grafo, misma frase, sin modelo de lenguaje y sin
 * coste. Tres decisiones la mantienen honesta:
 *
 *  1. **Solo aristas SALIENTES y estructurales.** Con las entrantes la frase
 *     hablaria de otros conceptos en la ficha de este.
 *  2. **Tres clausulas como maximo.** Es un resumen de una linea, no un parrafo:
 *     en cuanto encadena seis verbos deja de leerse y empieza a enumerarse.
 *  3. **No sustituye al resumen editorial.** Se pinta debajo de las conexiones y
 *     dice en prosa lo que las conexiones dicen en lista, para quien prefiere leer.
 */
export function buildConceptSentence(
  name: string,
  relations: readonly AdjacentRelation[],
  styles: RelationStyleMap,
  locale: Locale,
  maxClauses = 3,
): string | null {
  const byType = new Map<string, { style: RelationStyle; targets: string[] }>();
  for (const relation of relations) {
    if (relation.direction !== "outgoing" || relation.status !== "published") continue;
    if (relation.other.status === "deprecated") continue;
    const style = styleFor(styles, relation.type.code);
    if (!style.structural) continue;
    const entry = byType.get(style.code) ?? { style, targets: [] };
    entry.targets.push(relation.other.name);
    byType.set(style.code, entry);
  }
  if (byType.size === 0) return null;

  const clauses = [...byType.values()]
    .sort((a, b) => a.style.priority - b.style.priority)
    .slice(0, maxClauses)
    .map((entry) => {
      const verb = relationVerb(entry.style, true, locale).toLocaleLowerCase(locale);
      return `${verb} ${joinNames(entry.targets.sort(), locale)}`;
    });

  return `${name} ${joinClauses(clauses, locale)}.`;
}

/** "a, b y c" en castellano; "a, b and c" en ingles. */
function joinNames(names: readonly string[], locale: Locale): string {
  const conjunction = locale === "en" ? "and" : "y";
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} ${conjunction} ${names.at(-1)}`;
}

/**
 * Une las clausulas, con punto y coma solo cuando hace falta.
 *
 * "requiere Namespaces y cgroups y se ejecuta sobre Kernel" se lee mal: el segundo
 * "y" parece parte de la enumeracion. Cuando alguna clausula ya trae conjuncion
 * dentro, se separan con punto y coma y el ultimo se marca igual. Sigue siendo
 * determinista — depende solo del contenido, no de nada externo.
 */
function joinClauses(clauses: readonly string[], locale: Locale): string {
  const conjunction = locale === "en" ? "and" : "y";
  if (clauses.length <= 1) return clauses[0] ?? "";
  const crowded = clauses.some((clause) => clause.includes(` ${conjunction} `));
  const separator = crowded ? "; " : ", ";
  return `${clauses.slice(0, -1).join(separator)}${crowded ? "; " : " "}${conjunction} ${clauses.at(-1)}`;
}
