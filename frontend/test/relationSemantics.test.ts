/**
 * La semantica de las relaciones en la interfaz.
 *
 * Lo que se protege aqui es la frontera: **la interfaz no decide que significa un
 * tipo, lo lee**. Si estos tests siguen pasando cuando alguien mete una tabla
 * `{ requires: "dependency" }` en un componente, no sirven de nada — de ahi que los
 * tipos de prueba lleven grupos deliberadamente cruzados (un `part_of` que es
 * arquitectura pero cuenta como dependencia) que ninguna tabla adivinaria.
 */
import { describe, expect, it } from "vitest";
import type { AdjacentRelation, RelationType } from "../src/api/types.js";
import { buildRelationStyles } from "../src/relationStyle.js";
import {
  buildConceptSentence,
  foundationLabel,
  groupConnections,
  relationVerb,
  typesInPerspective,
} from "../src/relationSemantics.js";

function type(overrides: Partial<RelationType> & { code: string }): RelationType {
  return {
    id: overrides.code,
    label: overrides.code,
    inverseCode: null,
    cardinality: "many-to-many",
    isSymmetric: false,
    isTransitive: false,
    allowCycles: false,
    group: "other",
    direction: "neutral",
    weight: 0.5,
    inDependencies: false,
    inLearning: false,
    inSimilarity: true,
    displayPriority: 50,
    ...overrides,
  } as RelationType;
}

const TYPES: RelationType[] = [
  type({
    code: "requires",
    label: "Requiere",
    inverseCode: "required_by",
    group: "dependency",
    direction: "forward",
    inDependencies: true,
    inLearning: true,
    displayPriority: 10,
  }),
  type({ code: "required_by", label: "Es requerido por", inverseCode: "requires", group: "dependency", direction: "backward", inDependencies: true, inLearning: true, displayPriority: 15 }),
  type({ code: "runs_on", label: "Se ejecuta sobre", group: "dependency", direction: "forward", inDependencies: true, inLearning: true, displayPriority: 25 }),
  // Arquitectura Y dependencia a la vez: el caso que delata una tabla de codigos.
  type({ code: "part_of", label: "Es parte de", group: "architecture", direction: "forward", inDependencies: true, inLearning: true, displayPriority: 12 }),
  type({ code: "exposes", label: "Expone", group: "architecture", direction: "backward", displayPriority: 40 }),
  type({ code: "secures", label: "Protege", group: "effect", direction: "backward", displayPriority: 50 }),
  // Sucesion: ordena el aprendizaje sin ser dependencia tecnica.
  type({ code: "succeeds", label: "Sucede a", group: "sequence", direction: "forward", inLearning: true, displayPriority: 55 }),
  type({ code: "alternative_to", label: "Es alternativa a", group: "comparison", direction: "peer", isSymmetric: true, allowCycles: true, displayPriority: 60 }),
  type({ code: "equivalent_to", label: "Es equivalente a", group: "equivalence", direction: "peer", isSymmetric: true, allowCycles: true, inSimilarity: false, displayPriority: 5 }),
];

const styles = buildRelationStyles(TYPES);

function relation(
  code: string,
  otherSlug: string,
  direction: "outgoing" | "incoming" = "outgoing",
): AdjacentRelation {
  return {
    relationId: `${code}-${otherSlug}-${direction}`,
    direction,
    type: { code, label: code, inverseLabel: null },
    other: {
      id: otherSlug,
      slug: otherSlug,
      name: otherSlug.charAt(0).toUpperCase() + otherSlug.slice(1),
      status: "published",
    },
    status: "published",
  };
}

describe("buildRelationStyles con semantica", () => {
  it("arrastra el grupo, la prioridad y si el tipo ordena el conocimiento", () => {
    expect(styles.get("requires")).toMatchObject({
      group: "dependency",
      priority: 10,
      structural: true,
    });
    expect(styles.get("alternative_to")).toMatchObject({
      group: "comparison",
      structural: false,
    });
    // "sucede a" no es dependencia tecnica pero si ordena el aprendizaje.
    expect(styles.get("succeeds")).toMatchObject({ group: "sequence", structural: true });
  });

  it("un tipo desconocido cae en 'otras' y no ordena nada", () => {
    expect(styles.get("inventado")).toBeUndefined();
    const groups = groupConnections([relation("inventado", "x")], styles);
    expect(groups.map((group) => group.group)).toEqual(["other"]);
  });
});

describe("agrupacion de conexiones", () => {
  it("agrupa por significado y no por tipo", () => {
    const groups = groupConnections(
      [
        relation("requires", "tcp"),
        relation("runs_on", "kernel"),
        relation("part_of", "linux"),
        relation("alternative_to", "podman"),
      ],
      styles,
    );
    const byGroup = new Map(groups.map((group) => [group.group, group.relations.length]));
    expect(byGroup.get("dependency")).toBe(2);
    expect(byGroup.get("architecture")).toBe(1);
    expect(byGroup.get("comparison")).toBe(1);
  });

  it("respeta el orden de lectura, no el alfabetico", () => {
    const groups = groupConnections(
      [relation("alternative_to", "a"), relation("requires", "b"), relation("part_of", "c")],
      styles,
    );
    expect(groups.map((group) => group.group)).toEqual([
      "architecture",
      "dependency",
      "comparison",
    ]);
  });

  it("dentro de un grupo ordena por prioridad del tipo", () => {
    const groups = groupConnections(
      [relation("runs_on", "kernel"), relation("requires", "tcp")],
      styles,
    );
    expect(groups[0]!.relations.map((item) => item.type.code)).toEqual(["requires", "runs_on"]);
  });

  it("no colapsa un grupo con una sola arista: el titulo es la mitad del dato", () => {
    const groups = groupConnections([relation("secures", "tls")], styles);
    expect(groups).toEqual([expect.objectContaining({ group: "effect" })]);
  });
});

describe("perspectivas", () => {
  it("cada perspectiva selecciona su familia", () => {
    expect([...typesInPerspective(styles, "comparisons")].sort()).toEqual([
      "alternative_to",
      "equivalent_to",
    ]);
    expect([...typesInPerspective(styles, "architecture")].sort()).toEqual([
      "exposes",
      "part_of",
    ]);
    // Aprendizaje incluye la sucesion; dependencias no.
    expect(typesInPerspective(styles, "learning").has("succeeds")).toBe(true);
    expect(typesInPerspective(styles, "dependencies").has("succeeds")).toBe(false);
    expect(typesInPerspective(styles, "all").size).toBe(TYPES.length);
  });

  it("deja fuera de dependencias lo que no afirma una dependencia", () => {
    const dependencies = typesInPerspective(styles, "dependencies");
    expect(dependencies.has("requires")).toBe(true);
    expect(dependencies.has("part_of")).toBe(true);
    expect(dependencies.has("secures")).toBe(false);
    expect(dependencies.has("alternative_to")).toBe(false);
  });
});

describe("verbo de una arista", () => {
  it("usa el tipo inverso al leer una arista entrante", () => {
    const requires = styles.get("requires")!;
    expect(relationVerb(requires, true, "es")).toBe("Requiere");
    expect(relationVerb(requires, false, "es")).toBe("Es requerido por");
  });

  it("marca la direccion en vez de mentir cuando no hay inversa declarada", () => {
    const runsOn = styles.get("runs_on")!;
    expect(relationVerb(runsOn, false, "es")).toBe("← Se ejecuta sobre");
  });

  it("traduce el verbo al ingles en las dos direcciones", () => {
    const requires = styles.get("requires")!;
    expect(relationVerb(requires, true, "en")).toBe("requires");
    expect(relationVerb(requires, false, "en")).toBe("is required by");
  });
});

describe("frase determinista", () => {
  it("compone la frase del ejemplo con las aristas reales", () => {
    const sentence = buildConceptSentence(
      "Docker",
      [
        relation("runs_on", "kernel"),
        relation("requires", "namespaces"),
        relation("requires", "cgroups"),
      ],
      styles,
      "es",
    );
    expect(sentence).toBe("Docker requiere Cgroups y Namespaces; y se ejecuta sobre Kernel.");
  });

  it("es determinista: la misma entrada da la misma frase", () => {
    const args = ["Docker", [relation("requires", "b"), relation("requires", "a")], styles, "es"] as const;
    expect(buildConceptSentence(...args)).toBe(buildConceptSentence(...args));
  });

  it("no habla de otros conceptos: ignora las aristas entrantes", () => {
    const sentence = buildConceptSentence(
      "Kernel",
      [relation("requires", "docker", "incoming")],
      styles,
      "es",
    );
    expect(sentence).toBeNull();
  });

  it("ignora las relaciones que no ordenan nada", () => {
    const sentence = buildConceptSentence("Docker", [relation("alternative_to", "podman")], styles, "es");
    expect(sentence).toBeNull();
  });

  it("no encadena mas clausulas de las pedidas", () => {
    const sentence = buildConceptSentence(
      "X",
      [
        relation("requires", "a"),
        relation("part_of", "b"),
        relation("runs_on", "c"),
        relation("succeeds", "d"),
      ],
      styles,
      "es",
      2,
    );
    expect(sentence).not.toContain("Se ejecuta sobre".toLowerCase());
    expect(sentence?.split(";")).toHaveLength(1);
  });

  it("funciona en ingles", () => {
    const sentence = buildConceptSentence(
      "Docker",
      [relation("runs_on", "kernel"), relation("requires", "namespaces")],
      styles,
      "en",
    );
    expect(sentence).toBe("Docker requires Namespaces and runs on Kernel.");
  });

  it("omite lo deprecado, que ya no afirma nada", () => {
    const stale = relation("requires", "sha-1");
    const sentence = buildConceptSentence(
      "Git",
      [{ ...stale, other: { ...stale.other, status: "deprecated" } }],
      styles,
      "es",
    );
    expect(sentence).toBeNull();
  });
});

describe("distancia al fundamento en palabras", () => {
  it("dice saltos y no un nivel inventado", () => {
    expect(
      foundationLabel({ level: 3, isFoundation: false, nearest: { name: "Kernel" } }, "es"),
    ).toBe("A 3 saltos de Kernel");
    expect(
      foundationLabel({ level: 1, isFoundation: false, nearest: { name: "Kernel" } }, "es"),
    ).toBe("A 1 salto de Kernel");
  });

  it("nombra al fundamento como tal", () => {
    expect(foundationLabel({ level: 0, isFoundation: true, nearest: null }, "es")).toBe(
      "Fundamento de su rama",
    );
  });

  it("no dice nada de un concepto que no alcanza ningun fundamento", () => {
    expect(foundationLabel({ level: null, isFoundation: false, nearest: null }, "es")).toBeNull();
  });
});
