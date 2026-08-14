/**
 * El lenguaje visual de los tipos de relacion.
 *
 * Lo que se protege no es que un tipo salga de un color concreto, sino la regla
 * de la que depende todo lo demas: **el trazo codifica la politica que publica
 * el backend**. Si eso se rompe, el mapa sigue dibujandose y nadie se entera —
 * simplemente pasa a mentir sobre que relaciones admiten ciclos.
 */
import { describe, expect, it } from "vitest";
import type { RelationType } from "../src/api/types.js";
import {
  FALLBACK_STYLE,
  buildRelationStyles,
  describePolicy,
  styleFor,
} from "../src/relationStyle.js";

function type(overrides: Partial<RelationType> & { code: string }): RelationType {
  return {
    label: overrides.code,
    inverseCode: null,
    cardinality: "many-to-many",
    isSymmetric: false,
    isTransitive: false,
    allowCycles: false,
    group: "other",
    direction: "neutral",
    inDependencies: false,
    inLearning: false,
    ...overrides,
  } as RelationType;
}

describe("buildRelationStyles", () => {
  it("codifica la politica en el trazo, no en el color", () => {
    const styles = buildRelationStyles([
      type({ code: "requires", allowCycles: false }),
      type({ code: "compares_with", isSymmetric: true, allowCycles: true }),
      type({ code: "succeeds", cardinality: "one-to-one" }),
    ]);

    expect(styles.get("requires")).toMatchObject({ dashed: false, directed: true, width: 1.5 });
    expect(styles.get("compares_with")).toMatchObject({ dashed: true, directed: false });
    expect(styles.get("succeeds")).toMatchObject({ width: 3 });
  });

  it("asigna un color distinto a cada uno de los doce tipos", () => {
    const styles = buildRelationStyles(
      Array.from({ length: 12 }, (_, index) => type({ code: `type-${String(index).padStart(2, "0")}` })),
    );

    expect(new Set([...styles.values()].map((style) => style.color)).size).toBe(12);
  });

  it("asigna los colores por orden alfabetico, no por orden de llegada", () => {
    const uno = buildRelationStyles([type({ code: "beta" }), type({ code: "alfa" })]);
    const otro = buildRelationStyles([type({ code: "alfa" }), type({ code: "beta" })]);

    expect(uno.get("alfa")!.color).toBe(otro.get("alfa")!.color);
    expect(uno.get("alfa")!.color).not.toBe(uno.get("beta")!.color);
  });

  it("resuelve la etiqueta inversa en los dos sentidos del par", () => {
    // De esto vive el articulo: la arista existe una sola vez, y el concepto
    // destino la lee con el verbo del tipo inverso ("Es requerido por QUIC").
    const styles = buildRelationStyles([
      type({ code: "requires", label: "Requiere", inverseCode: "required_by" }),
      type({ code: "required_by", label: "Es requerido por", inverseCode: "requires" }),
    ]);

    expect(styles.get("requires")!.inverseLabel).toBe("Es requerido por");
    expect(styles.get("required_by")!.inverseLabel).toBe("Requiere");
  });

  it("no se rompe si la inversa declarada no esta en el catalogo", () => {
    const styles = buildRelationStyles([
      type({ code: "requires", inverseCode: "no_esta_aqui" }),
    ]);

    expect(styles.get("requires")!.inverseLabel).toBeNull();
  });

  it("un catalogo grande no se queda sin color", () => {
    const many = Array.from({ length: 12 }, (_, i) => type({ code: `t${i}` }));
    const styles = buildRelationStyles(many);

    expect([...styles.values()].every((s) => s.color !== "")).toBe(true);
  });
});

describe("styleFor", () => {
  it("devuelve el estilo de reserva para un tipo desconocido", () => {
    // Pasa de verdad: el log de eventos puede nombrar un tipo que ya no esta en
    // el catalogo vigente del dominio.
    expect(styleFor(buildRelationStyles([]), "inventado")).toBe(FALLBACK_STYLE);
  });
});

describe("describePolicy", () => {
  it("dice en palabras lo mismo que dice el trazo", () => {
    const styles = buildRelationStyles([
      type({ code: "compares_with", isSymmetric: true, allowCycles: true }),
      type({ code: "succeeds", cardinality: "one-to-one" }),
    ]);

    expect(describePolicy(styles.get("compares_with")!)).toBe("simetrica · admite ciclos");
    expect(describePolicy(styles.get("succeeds")!)).toBe("dirigida · aciclica · uno a uno");
  });
});
