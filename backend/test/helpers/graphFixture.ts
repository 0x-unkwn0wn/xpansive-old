/**
 * Snapshots del grafo escritos a mano, sin base de datos.
 *
 * Es lo que compra la separacion de `graph/`: los algoritmos reciben un snapshot,
 * asi que un test puede declarar cinco conceptos y cuatro aristas en tres lineas y
 * comprobar el resultado a ojo. Con fixtures reales cada caso costaria una docena
 * de inserciones y el resultado esperado habria que deducirlo.
 *
 * La sintaxis de una arista es la del proyecto: "origen tipo destino", igual que el
 * trio con el que se nombra una relacion en la API.
 */
import type {
  GraphSnapshot,
  SnapshotConcept,
  SnapshotEdge,
  SnapshotRelationType,
  SnapshotUsage,
} from "../../src/graph/types.js";

/**
 * Vocabulario de prueba, deliberadamente parecido al real pero mas pequeno.
 *
 * Incluye a proposito un par inverso (`requires` / `required_by`) y un tipo
 * `backward` sin pareja materializada (`hosts`), porque la inversion de direccion
 * es donde este codigo se puede equivocar en silencio.
 */
export const TEST_RELATION_TYPES: SnapshotRelationType[] = [
  {
    code: "requires",
    label: "Requiere",
    inverseCode: "required_by",
    isSymmetric: false,
    group: "dependency",
    direction: "forward",
    weight: 1,
    inDependencies: true,
    inLearning: true,
    inSimilarity: true,
    displayPriority: 10,
  },
  {
    code: "required_by",
    label: "Es requerido por",
    inverseCode: "requires",
    isSymmetric: false,
    group: "dependency",
    direction: "backward",
    weight: 1,
    inDependencies: true,
    inLearning: true,
    inSimilarity: true,
    displayPriority: 15,
  },
  {
    code: "hosts",
    label: "Aloja",
    inverseCode: "runs_on",
    isSymmetric: false,
    group: "dependency",
    direction: "backward",
    weight: 0.9,
    inDependencies: true,
    inLearning: true,
    inSimilarity: true,
    displayPriority: 30,
  },
  {
    code: "part_of",
    label: "Es parte de",
    inverseCode: null,
    isSymmetric: false,
    group: "architecture",
    direction: "forward",
    weight: 0.9,
    inDependencies: true,
    inLearning: true,
    inSimilarity: true,
    displayPriority: 12,
  },
  {
    /** Ordena el aprendizaje sin ser dependencia tecnica: separa las dos lentes. */
    code: "succeeds",
    label: "Sucede a",
    inverseCode: null,
    isSymmetric: false,
    group: "sequence",
    direction: "forward",
    weight: 0.5,
    inDependencies: false,
    inLearning: true,
    inSimilarity: true,
    displayPriority: 55,
  },
  {
    code: "alternative_to",
    label: "Es alternativa a",
    inverseCode: null,
    isSymmetric: true,
    group: "comparison",
    direction: "peer",
    weight: 0.3,
    inDependencies: false,
    inLearning: false,
    inSimilarity: true,
    displayPriority: 60,
  },
  {
    code: "equivalent_to",
    label: "Es equivalente a",
    inverseCode: null,
    isSymmetric: true,
    group: "equivalence",
    direction: "peer",
    weight: 0.2,
    inDependencies: false,
    inLearning: false,
    inSimilarity: false,
    displayPriority: 5,
  },
];

export interface TestConceptSpec {
  slug: string;
  name?: string;
  kind?: string;
  status?: SnapshotConcept["status"];
}

export interface TestRouteSpec {
  slug: string;
  title?: string;
  domain: string;
  domainName?: string;
  status?: "draft" | "published";
  /** Un bloque por array de slugs; el primero de cada bloque es `primary`. */
  blocks: string[][];
}

export interface TestGraphSpec {
  concepts: Array<string | TestConceptSpec>;
  /** "origen tipo destino". */
  edges?: string[];
  routes?: TestRouteSpec[];
  types?: SnapshotRelationType[];
  space?: { code: string; name: string };
}

export function buildTestSnapshot(spec: TestGraphSpec): GraphSnapshot {
  const space = spec.space ?? { code: "computer-science", name: "Computer Science" };

  const concepts: SnapshotConcept[] = spec.concepts.map((entry) => {
    const item = typeof entry === "string" ? { slug: entry } : entry;
    return {
      // El id es el slug: en un test un UUID solo hace ilegible el mensaje de
      // fallo, y nada de graph/ interpreta el formato del id.
      id: item.slug,
      slug: item.slug,
      name: item.name ?? item.slug.toUpperCase(),
      kind: item.kind === undefined ? null : { code: item.kind, label: item.kind },
      status: item.status ?? "published",
      knowledgeSpace: space,
    };
  });

  const conceptById = new Map(concepts.map((concept) => [concept.id, concept]));
  const conceptBySlug = new Map(concepts.map((concept) => [concept.slug, concept]));

  const types = new Map<string, SnapshotRelationType>(
    (spec.types ?? TEST_RELATION_TYPES).map((type) => [type.code, type]),
  );

  const edges: SnapshotEdge[] = [];
  const outgoing = new Map<string, SnapshotEdge[]>();
  const incoming = new Map<string, SnapshotEdge[]>();
  for (const [index, raw] of (spec.edges ?? []).entries()) {
    const [sourceId, typeCode, targetId] = raw.split(/\s+/);
    if (sourceId === undefined || typeCode === undefined || targetId === undefined) {
      throw new Error(`Arista mal escrita: "${raw}". Formato: "origen tipo destino".`);
    }
    if (!conceptById.has(sourceId)) throw new Error(`Concepto no declarado: "${sourceId}".`);
    if (!conceptById.has(targetId)) throw new Error(`Concepto no declarado: "${targetId}".`);
    if (!types.has(typeCode)) throw new Error(`Tipo no declarado: "${typeCode}".`);
    const edge: SnapshotEdge = { id: `e${index + 1}`, sourceId, targetId, typeCode };
    edges.push(edge);
    outgoing.set(sourceId, [...(outgoing.get(sourceId) ?? []), edge]);
    incoming.set(targetId, [...(incoming.get(targetId) ?? []), edge]);
  }

  const usage: SnapshotUsage[] = [];
  for (const route of spec.routes ?? []) {
    for (const [blockIndex, blockConcepts] of route.blocks.entries()) {
      for (const [conceptIndex, slug] of blockConcepts.entries()) {
        if (!conceptById.has(slug)) throw new Error(`Concepto no declarado: "${slug}".`);
        usage.push({
          conceptId: slug,
          space,
          domain: { code: route.domain, name: route.domainName ?? route.domain },
          route: {
            id: route.slug,
            slug: route.slug,
            title: route.title ?? route.slug,
            status: route.status ?? "published",
          },
          block: {
            id: `${route.slug}#${blockIndex + 1}`,
            position: blockIndex + 1,
            title: `Bloque ${blockIndex + 1}`,
          },
          role: conceptIndex === 0 ? "primary" : "support",
          required: true,
        });
      }
    }
  }

  const usageByConcept = new Map<string, SnapshotUsage[]>();
  const usageByRoute = new Map<string, SnapshotUsage[]>();
  for (const use of usage) {
    usageByConcept.set(use.conceptId, [...(usageByConcept.get(use.conceptId) ?? []), use]);
    usageByRoute.set(use.route.id, [...(usageByRoute.get(use.route.id) ?? []), use]);
  }

  return {
    revision: "test",
    builtAt: new Date("2026-08-07T00:00:00Z"),
    concepts,
    conceptById,
    conceptBySlug,
    edges,
    outgoing,
    incoming,
    types,
    usage,
    usageByConcept,
    usageByRoute,
    memo: { oriented: new Map() },
  };
}

/** Los slugs de un recorrido, que es lo que se compara en casi todos los casos. */
export function slugsOf(items: readonly { concept: { slug: string } }[]): string[] {
  return items.map((item) => item.concept.slug);
}
