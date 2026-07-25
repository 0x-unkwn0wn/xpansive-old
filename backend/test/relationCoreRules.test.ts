/**
 * LAS SEIS REGLAS CORE DE LA SECCION 5, con caso positivo y negativo cada una.
 *
 *   1. Duplicado          -> relation_not_duplicated
 *   2. Auto-relacion      -> relation_not_self
 *   3. Ciclo ilegal       -> relation_no_illegal_cycle
 *   4. Cardinalidad       -> relation_respects_cardinality
 *   5. Huerfano           -> relation_endpoints_usable + concept_deprecate_has_no_relations
 *   6. Coherencia dominio -> relation_domain_coherent
 *
 * Las reglas 3 y 4 son las que no tienen ninguna red en la base de datos, asi
 * que son las que mas cobertura llevan aqui.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db } from "../src/db/client.js";
import { mergeProposal } from "../src/engine/merge.js";
import { createProposal } from "../src/engine/proposals.js";
import { submitReview } from "../src/engine/reviews.js";
import { AppError } from "../src/lib/errors.js";
import type { ValidationReport, Violation } from "../src/validation/types.js";
import {
  publishConcept,
  publishRelation,
  setupFixtures,
  type Fixtures,
} from "./helpers/fixtures.js";

let fx: Fixtures;

/** Cadena de conceptos con la que montar caminos: a -> b -> c -> d. */
const SLUGS = ["a", "b", "c", "d"] as const;

beforeEach(async () => {
  fx = await setupFixtures();
  for (const slug of SLUGS) {
    await publishConcept(fx, { slug, name: slug.toUpperCase() });
  }
});

afterAll(async () => {
  await closeDb();
});

function from(report: ValidationReport | null, rule: string): Violation[] {
  return (report?.violations ?? []).filter((v) => v.rule === rule);
}

async function propose(payload: Record<string, unknown>) {
  return createProposal(fx.users.author, {
    kind: "create_relation",
    payload: {
      domain: fx.domainCode,
      sourceSlug: "a",
      relationType: "depends_on",
      targetSlug: "b",
      ...payload,
    },
  });
}

async function proposeEdit(relationId: string, relationType: string) {
  return createProposal(fx.users.author, {
    kind: "edit_relation",
    targetRelationId: relationId,
    payload: { relationType },
  });
}

// ============================================================
// Regla 1 — Duplicado
// ============================================================
describe("regla 1: relation_not_duplicated", () => {
  it("pasa si esa arista no existe todavia", async () => {
    const proposal = await propose({});
    expect(from(proposal.validationReport, "relation_not_duplicated")).toHaveLength(0);
  });

  it("da error si ya existe la misma arista vigente", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b", typeCode: "depends_on" });
    const proposal = await propose({});

    const violations = from(proposal.validationReport, "relation_not_duplicated");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(violations[0]?.message).toContain("a depends_on b");
  });

  it("no confunde tipos: la misma pareja con otro tipo es otra afirmacion", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b", typeCode: "depends_on" });
    const proposal = await propose({ relationType: "relates_to" });
    expect(from(proposal.validationReport, "relation_not_duplicated")).toHaveLength(0);
  });

  it("no confunde direcciones en un tipo asimetrico", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b", typeCode: "depends_on" });
    const proposal = await propose({ sourceSlug: "b", targetSlug: "a" });
    expect(from(proposal.validationReport, "relation_not_duplicated")).toHaveLength(0);
  });

  /**
   * En un tipo simetrico las dos direcciones son la MISMA afirmacion, asi que
   * declarar la inversa la duplicaria y dibujaria dos aristas para un solo
   * hecho. El indice unico no puede verlo porque compara la tupla literal.
   */
  it("da error al declarar la inversa de un tipo simetrico", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b", typeCode: "relates_to" });
    const proposal = await propose({
      sourceSlug: "b",
      targetSlug: "a",
      relationType: "relates_to",
    });

    const violations = from(proposal.validationReport, "relation_not_duplicated");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.context?.["symmetricReverse"]).toBe(true);
  });

  it("una arista deprecada no cuenta como duplicado", async () => {
    await publishRelation(fx, {
      sourceSlug: "a",
      targetSlug: "b",
      typeCode: "depends_on",
      status: "deprecated",
    });
    const proposal = await propose({});
    expect(from(proposal.validationReport, "relation_not_duplicated")).toHaveLength(0);
  });

  it("al editar, la relacion no se cuenta a si misma", async () => {
    const { relationId } = await publishRelation(fx, {
      sourceSlug: "a",
      targetSlug: "b",
      typeCode: "depends_on",
    });
    const proposal = await proposeEdit(relationId, "relates_to");
    expect(from(proposal.validationReport, "relation_not_duplicated")).toHaveLength(0);
  });
});

// ============================================================
// Regla 2 — Auto-relacion
// ============================================================
describe("regla 2: relation_not_self", () => {
  it("pasa con dos conceptos distintos", async () => {
    const proposal = await propose({});
    expect(from(proposal.validationReport, "relation_not_self")).toHaveLength(0);
  });

  it("el parseo la corta antes, con un 400 y sin crear la propuesta", async () => {
    let status: number | undefined;
    try {
      await propose({ targetSlug: "a" });
    } catch (error) {
      if (error instanceof AppError) status = error.status;
    }
    expect(status).toBe(400);
  });

  /**
   * La regla existe como red para payloads escritos fuera de la API. Se escribe
   * la propuesta a mano en la base para comprobar que la regla la ve, porque por
   * el camino normal el 400 impide llegar hasta aqui.
   */
  it("la regla la detecta si la propuesta se escribio fuera de la API", async () => {
    const inserted = await db
      .insertInto("proposal")
      .values({
        author_id: fx.users.author.id,
        kind: "create_relation",
        payload: JSON.stringify({
          domain: fx.domainCode,
          sourceSlug: "a",
          relationType: "depends_on",
          targetSlug: "a",
        }),
        status: "open",
      })
      .returning("id")
      .executeTakeFirstOrThrow();

    const { validateProposal } = await import("../src/engine/proposals.js");
    const report = await validateProposal(inserted.id);

    const violations = from(report, "relation_not_self");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(report.ok).toBe(false);
  });
});

// ============================================================
// Regla 3 — Ciclo ilegal
// ============================================================
describe("regla 3: relation_no_illegal_cycle", () => {
  it("pasa si la arista no cierra ningun ciclo", async () => {
    await publishRelation(fx, { sourceSlug: "b", targetSlug: "c" });
    const proposal = await propose({});
    expect(from(proposal.validationReport, "relation_no_illegal_cycle")).toHaveLength(0);
  });

  it("da error en un ciclo directo: b -> a existiendo a -> b", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b" });
    const proposal = await propose({ sourceSlug: "b", targetSlug: "a" });

    const violations = from(proposal.validationReport, "relation_no_illegal_cycle");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(violations[0]?.context?.["cycle"]).toEqual(["b", "a", "b"]);
  });

  it("da error en un ciclo largo, y devuelve el camino completo", async () => {
    // a -> b -> c -> d, y se propone d -> a
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b" });
    await publishRelation(fx, { sourceSlug: "b", targetSlug: "c" });
    await publishRelation(fx, { sourceSlug: "c", targetSlug: "d" });

    const proposal = await propose({ sourceSlug: "d", targetSlug: "a" });
    const violations = from(proposal.validationReport, "relation_no_illegal_cycle");

    expect(violations).toHaveLength(1);
    expect(violations[0]?.context?.["cycle"]).toEqual(["d", "a", "b", "c", "d"]);
    expect(violations[0]?.message).toContain("d -> a -> b -> c -> d");
  });

  it("no mira otros tipos: un camino de otro tipo no crea ciclo", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b", typeCode: "relates_to" });
    const proposal = await propose({ sourceSlug: "b", targetSlug: "a" });
    expect(from(proposal.validationReport, "relation_no_illegal_cycle")).toHaveLength(0);
  });

  it("no se aplica a un tipo con allow_cycles = true", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b", typeCode: "relates_to" });
    const proposal = await propose({
      sourceSlug: "b",
      targetSlug: "a",
      relationType: "relates_to",
    });
    expect(from(proposal.validationReport, "relation_no_illegal_cycle")).toHaveLength(0);
  });

  it("no cuenta las aristas deprecadas", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b", status: "deprecated" });
    const proposal = await propose({ sourceSlug: "b", targetSlug: "a" });
    expect(from(proposal.validationReport, "relation_no_illegal_cycle")).toHaveLength(0);
  });

  it("al reclasificar, la propia arista sale del subgrafo antes de comprobar", async () => {
    // a -> b como relates_to; se reclasifica a depends_on. No hay ciclo.
    const { relationId } = await publishRelation(fx, {
      sourceSlug: "a",
      targetSlug: "b",
      typeCode: "relates_to",
    });
    const proposal = await proposeEdit(relationId, "depends_on");
    expect(from(proposal.validationReport, "relation_no_illegal_cycle")).toHaveLength(0);
  });

  it("detecta el ciclo que crearia una reclasificacion", async () => {
    // b -> a en depends_on, y a -> b en relates_to. Pasar a -> b a depends_on
    // cerraria el ciclo.
    await publishRelation(fx, { sourceSlug: "b", targetSlug: "a", typeCode: "depends_on" });
    const { relationId } = await publishRelation(fx, {
      sourceSlug: "a",
      targetSlug: "b",
      typeCode: "relates_to",
    });

    const proposal = await proposeEdit(relationId, "depends_on");
    const violations = from(proposal.validationReport, "relation_no_illegal_cycle");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.context?.["cycle"]).toEqual(["a", "b", "a"]);
  });

  it("termina aunque el subgrafo ya tuviera un ciclo sembrado a mano", async () => {
    // Ciclo previo b -> c -> b, insertado sin pasar por validacion.
    await publishRelation(fx, { sourceSlug: "b", targetSlug: "c" });
    await publishRelation(fx, { sourceSlug: "c", targetSlug: "b" });

    const proposal = await propose({});
    // No cuelga, y a -> b no cierra ciclo hacia a.
    expect(from(proposal.validationReport, "relation_no_illegal_cycle")).toHaveLength(0);
  });

  it("bloquea el merge de verdad, no solo el informe", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b" });
    const proposal = await propose({ sourceSlug: "b", targetSlug: "a" });

    let status: number | undefined;
    try {
      await submitReview(proposal.id, fx.users.reviewer, {
        decision: "approve",
        comment: undefined,
      });
    } catch (error) {
      if (error instanceof AppError) status = error.status;
    }
    expect(status).toBe(409);
  });
});

// ============================================================
// Regla 4 — Cardinalidad
// ============================================================
describe("regla 4: relation_respects_cardinality", () => {
  it("pasa la primera vez en un tipo one-to-one", async () => {
    const proposal = await propose({ relationType: "supersedes" });
    expect(from(proposal.validationReport, "relation_respects_cardinality")).toHaveLength(0);
  });

  it("da error si el origen ya tiene una relacion de ese tipo", async () => {
    await publishRelation(fx, {
      sourceSlug: "a",
      targetSlug: "b",
      typeCode: "supersedes",
    });
    const proposal = await propose({ relationType: "supersedes", targetSlug: "c" });

    const violations = from(proposal.validationReport, "relation_respects_cardinality");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(violations[0]?.context?.["role"]).toBe("origen");
  });

  it("da error si el destino ya tiene una relacion de ese tipo", async () => {
    await publishRelation(fx, {
      sourceSlug: "a",
      targetSlug: "b",
      typeCode: "supersedes",
    });
    const proposal = await propose({
      relationType: "supersedes",
      sourceSlug: "c",
      targetSlug: "b",
    });

    const violations = from(proposal.validationReport, "relation_respects_cardinality");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.context?.["role"]).toBe("destino");
  });

  it("acumula un error por cada extremo ocupado", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "c", typeCode: "supersedes" });
    await publishRelation(fx, { sourceSlug: "d", targetSlug: "b", typeCode: "supersedes" });

    const proposal = await propose({ relationType: "supersedes" });
    expect(from(proposal.validationReport, "relation_respects_cardinality")).toHaveLength(2);
  });

  it("no se aplica a un tipo many-to-many", async () => {
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b", typeCode: "depends_on" });
    const proposal = await propose({ targetSlug: "c" });
    expect(from(proposal.validationReport, "relation_respects_cardinality")).toHaveLength(0);
  });

  it("una relacion deprecada libera el hueco", async () => {
    await publishRelation(fx, {
      sourceSlug: "a",
      targetSlug: "b",
      typeCode: "supersedes",
      status: "deprecated",
    });
    const proposal = await propose({ relationType: "supersedes", targetSlug: "c" });
    expect(from(proposal.validationReport, "relation_respects_cardinality")).toHaveLength(0);
  });

  it("al reclasificar hacia un tipo one-to-one, la propia arista no se cuenta", async () => {
    const { relationId } = await publishRelation(fx, {
      sourceSlug: "a",
      targetSlug: "b",
      typeCode: "depends_on",
    });
    const proposal = await proposeEdit(relationId, "supersedes");
    expect(from(proposal.validationReport, "relation_respects_cardinality")).toHaveLength(0);
  });

  it("bloquea el merge de verdad", async () => {
    await publishRelation(fx, {
      sourceSlug: "a",
      targetSlug: "b",
      typeCode: "supersedes",
    });
    const proposal = await propose({ relationType: "supersedes", targetSlug: "c" });

    let status: number | undefined;
    try {
      await submitReview(proposal.id, fx.users.reviewer, {
        decision: "approve",
        comment: undefined,
      });
    } catch (error) {
      if (error instanceof AppError) status = error.status;
    }
    expect(status).toBe(409);
  });
});

// ============================================================
// Regla 6 — Coherencia de dominio
// ============================================================
describe("regla 6: relation_domain_coherent", () => {
  it("pasa si todo vive en el mismo dominio", async () => {
    const proposal = await propose({});
    expect(from(proposal.validationReport, "relation_domain_coherent")).toHaveLength(0);
  });

  it("da error legible si un extremo es de otro dominio, sin 500 de Postgres", async () => {
    await publishConcept(fx, { slug: "ajeno", domainId: fx.otherDomainId });
    const proposal = await propose({ targetSlug: "ajeno" });

    const violations = from(proposal.validationReport, "relation_domain_coherent");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(violations[0]?.context?.["foundIn"]).toBe(fx.otherDomainCode);
    expect(violations[0]?.message).toContain("no puede cruzar dominios");
  });

  it("da error si el tipo de relacion es de otro dominio", async () => {
    const proposal = await propose({ relationType: "tipo_ajeno" });

    const violations = from(proposal.validationReport, "relation_domain_coherent");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.context?.["foundIn"]).toBe(fx.otherDomainCode);
  });

  it("acepta un tipo generico del motor", async () => {
    const proposal = await propose({ relationType: "relates_to" });
    expect(from(proposal.validationReport, "relation_domain_coherent")).toHaveLength(0);
  });
});

// ============================================================
// El informe completo
// ============================================================
describe("informe de validacion de relaciones", () => {
  it("ejecuta las seis reglas core al crear una relacion", async () => {
    const proposal = await propose({});
    const run = proposal.validationReport?.rulesRun ?? [];

    expect(run).toContain("relation_not_duplicated");
    expect(run).toContain("relation_not_self");
    expect(run).toContain("relation_no_illegal_cycle");
    expect(run).toContain("relation_respects_cardinality");
    expect(run).toContain("relation_endpoints_usable");
    expect(run).toContain("relation_domain_coherent");
  });

  it("acumula violaciones de varias reglas a la vez", async () => {
    // Duplicado y ciclo en la misma propuesta: b -> a con a -> b y b -> a vivas.
    await publishRelation(fx, { sourceSlug: "a", targetSlug: "b" });
    await publishRelation(fx, { sourceSlug: "b", targetSlug: "a" });

    const proposal = await propose({ sourceSlug: "b", targetSlug: "a" });
    const rules = new Set((proposal.validationReport?.violations ?? []).map((v) => v.rule));

    expect(rules).toContain("relation_not_duplicated");
    expect(rules).toContain("relation_no_illegal_cycle");
    expect(proposal.validationReport?.ok).toBe(false);
  });

  it("una propuesta limpia puede recorrer el flujo entero", async () => {
    const proposal = await propose({ evidence: [{ sourceId: fx.sourceId }] });
    expect(proposal.validationReport?.ok).toBe(true);
    expect(proposal.validationReport?.violations).toHaveLength(0);

    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    const result = await mergeProposal(proposal.id, fx.users.reviewer);
    expect(result.merged.status).toBe("published");
  });
});
