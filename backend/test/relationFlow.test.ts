/**
 * Flujo completo de una propuesta de relacion, y sus reglas de validacion.
 *
 * Mismas garantias que en conceptos (revision obligatoria, versiones inmutables,
 * revalidacion al fusionar) mas las propias de las aristas: los extremos no se
 * editan, el tipo si, y el trio identifica la relacion en lenguaje humano.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db } from "../src/db/client.js";
import { getConceptDetail } from "../src/engine/concepts.js";
import { mergeProposal } from "../src/engine/merge.js";
import { createProposal, getProposalDetail } from "../src/engine/proposals.js";
import {
  getDomainGraph,
  getRelationDetail,
  listRelationVersions,
  listRelations,
} from "../src/engine/relations.js";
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

beforeEach(async () => {
  fx = await setupFixtures();
  // Tres conceptos publicados con los que tejer aristas.
  await publishConcept(fx, { slug: "alfa", name: "Alfa" });
  await publishConcept(fx, { slug: "beta", name: "Beta" });
  await publishConcept(fx, { slug: "gamma", name: "Gamma" });
});

afterAll(async () => {
  await closeDb();
});

async function failsWith(
  operation: () => Promise<unknown>,
): Promise<{ status: number; code: string; message: string }> {
  try {
    await operation();
  } catch (error) {
    if (error instanceof AppError) {
      return { status: error.status, code: error.code, message: error.message };
    }
    throw error;
  }
  throw new Error("Se esperaba un fallo y la operacion salio bien.");
}

function from(report: ValidationReport | null, rule: string): Violation[] {
  return (report?.violations ?? []).filter((v) => v.rule === rule);
}

async function proposeRelation(
  overrides: Record<string, unknown> = {},
  author = fx.users.author,
) {
  return createProposal(author, {
    kind: "create_relation",
    payload: {
      domain: fx.domainCode,
      sourceSlug: "alfa",
      relationType: "depends_on",
      targetSlug: "beta",
      ...overrides,
    },
  });
}

/** Abre, aprueba y fusiona en un paso, para los tests que solo quieren el efecto. */
async function mergeNow(proposalId: string) {
  await submitReview(proposalId, fx.users.reviewer, {
    decision: "approve",
    comment: undefined,
  });
  return mergeProposal(proposalId, fx.users.reviewer);
}

describe("apertura de propuestas de relacion", () => {
  it("nace en open, validada, y sin tocar el grafo", async () => {
    const proposal = await proposeRelation();

    expect(proposal.status).toBe("open");
    expect(proposal.validationReport?.ok).toBe(true);
    expect(proposal.targetRelationId).toBeNull();

    const relations = await db.selectFrom("relation").selectAll().execute();
    expect(relations).toHaveLength(0);
  });

  it("rechaza una auto-relacion al parsear, sin crear la propuesta", async () => {
    const failure = await failsWith(() => proposeRelation({ targetSlug: "alfa" }));

    expect(failure.status).toBe(400);
    expect(failure.message).toContain("mismo concepto");
    const proposals = await db.selectFrom("proposal").selectAll().execute();
    // Solo las tres propuestas de los conceptos del fixture.
    expect(proposals).toHaveLength(3);
  });

  it("rechaza cambiar los extremos en una edicion", async () => {
    const created = await mergeNow((await proposeRelation()).id);

    const failure = await failsWith(() =>
      createProposal(fx.users.author, {
        kind: "edit_relation",
        targetRelationId: created.merged.entityId,
        payload: { targetSlug: "gamma" },
      }),
    );

    expect(failure.status).toBe(400);
    expect(failure.message).toContain("sujeto de la afirmacion");
  });

  it("una edicion que no pide nada es un 400", async () => {
    const created = await mergeNow((await proposeRelation()).id);
    const failure = await failsWith(() =>
      createProposal(fx.users.author, {
        kind: "edit_relation",
        targetRelationId: created.merged.entityId,
        payload: {},
      }),
    );
    expect(failure.status).toBe(400);
  });
});

describe("identificacion de la relacion objetivo", () => {
  it("acepta el id de la relacion", async () => {
    const created = await mergeNow((await proposeRelation()).id);

    const proposal = await createProposal(fx.users.author, {
      kind: "deprecate_relation",
      targetRelationId: created.merged.entityId,
      payload: { reason: "Motivo suficientemente largo para el parseo." },
    });
    expect(proposal.targetRelationId).toBe(created.merged.entityId);
  });

  it("acepta el trio origen/tipo/destino, que es como se nombra en lenguaje humano", async () => {
    const created = await mergeNow((await proposeRelation()).id);

    const proposal = await createProposal(fx.users.author, {
      kind: "deprecate_relation",
      domain: fx.domainCode,
      targetTriple: {
        sourceSlug: "alfa",
        relationType: "depends_on",
        targetSlug: "beta",
      },
      payload: { reason: "Motivo suficientemente largo para el parseo." },
    });
    expect(proposal.targetRelationId).toBe(created.merged.entityId);
  });

  it("da 404 si el trio no corresponde a ninguna relacion vigente", async () => {
    const failure = await failsWith(() =>
      createProposal(fx.users.author, {
        kind: "deprecate_relation",
        domain: fx.domainCode,
        targetTriple: {
          sourceSlug: "alfa",
          relationType: "depends_on",
          targetSlug: "gamma",
        },
        payload: { reason: "Motivo suficientemente largo para el parseo." },
      }),
    );
    expect(failure.status).toBe(404);
  });

  it("exige alguna forma de identificar la relacion", async () => {
    const failure = await failsWith(() =>
      createProposal(fx.users.author, {
        kind: "deprecate_relation",
        payload: { reason: "Motivo suficientemente largo para el parseo." },
      }),
    );
    expect(failure.status).toBe(400);
  });
});

describe("regla relation_endpoints_usable", () => {
  it("pasa con dos conceptos publicados", async () => {
    const proposal = await proposeRelation();
    expect(from(proposal.validationReport, "relation_endpoints_usable")).toHaveLength(0);
  });

  it("da error si el origen no existe", async () => {
    const proposal = await proposeRelation({ sourceSlug: "fantasma" });
    const violations = from(proposal.validationReport, "relation_endpoints_usable");

    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(violations[0]?.context?.["role"]).toBe("origen");
  });

  it("da error si el destino no existe", async () => {
    const proposal = await proposeRelation({ targetSlug: "fantasma" });
    expect(from(proposal.validationReport, "relation_endpoints_usable")[0]?.context?.["role"]).toBe(
      "destino",
    );
  });

  it("da error si un extremo esta deprecado", async () => {
    await publishConcept(fx, { slug: "obsoleto", status: "deprecated" });
    const proposal = await proposeRelation({ targetSlug: "obsoleto" });

    const violations = from(proposal.validationReport, "relation_endpoints_usable");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain("deprecado");
  });

  it("acumula un error por cada extremo malo", async () => {
    const proposal = await proposeRelation({
      sourceSlug: "fantasma-uno",
      targetSlug: "fantasma-dos",
    });
    expect(from(proposal.validationReport, "relation_endpoints_usable")).toHaveLength(2);
  });

  it("no cruza dominios: un concepto de otro dominio no vale como extremo", async () => {
    await publishConcept(fx, { slug: "ajeno", domainId: fx.otherDomainId });
    const proposal = await proposeRelation({ targetSlug: "ajeno" });
    expect(from(proposal.validationReport, "relation_endpoints_usable")[0]?.severity).toBe(
      "error",
    );
  });
});

describe("regla relation_type_resolvable", () => {
  it("acepta un tipo del dominio", async () => {
    const proposal = await proposeRelation({ relationType: "depends_on" });
    expect(from(proposal.validationReport, "relation_type_resolvable")).toHaveLength(0);
  });

  it("acepta un tipo generico del motor", async () => {
    const proposal = await proposeRelation({ relationType: "relates_to" });
    expect(from(proposal.validationReport, "relation_type_resolvable")).toHaveLength(0);
  });

  it("da error si el tipo no existe, y lista los validos", async () => {
    const proposal = await proposeRelation({ relationType: "inventado" });
    const violations = from(proposal.validationReport, "relation_type_resolvable");

    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(violations[0]?.context?.["available"]).toEqual(
      expect.arrayContaining(["depends_on", "relates_to"]),
    );
  });

  it("da error si el tipo pertenece a otro dominio", async () => {
    const proposal = await proposeRelation({ relationType: "tipo_ajeno" });
    expect(from(proposal.validationReport, "relation_type_resolvable")[0]?.severity).toBe(
      "error",
    );
  });
});

describe("regla relation_target_editable", () => {
  it("pasa sobre una relacion publicada", async () => {
    const created = await mergeNow((await proposeRelation()).id);
    const proposal = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "relates_to" },
    });
    expect(from(proposal.validationReport, "relation_target_editable")).toHaveLength(0);
  });

  it("da error al editar una relacion deprecada", async () => {
    const { relationId } = await publishRelation(fx, {
      sourceSlug: "alfa",
      targetSlug: "beta",
      typeCode: "depends_on",
      status: "deprecated",
    });

    const proposal = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: relationId,
      payload: { relationType: "relates_to" },
    });

    const violations = from(proposal.validationReport, "relation_target_editable");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.message).toContain("deprecada");
  });

  it("da error al deprecar algo ya deprecado", async () => {
    const { relationId } = await publishRelation(fx, {
      sourceSlug: "alfa",
      targetSlug: "beta",
      typeCode: "depends_on",
      status: "deprecated",
    });

    const proposal = await createProposal(fx.users.author, {
      kind: "deprecate_relation",
      targetRelationId: relationId,
      payload: { reason: "Motivo suficientemente largo para el parseo." },
    });
    expect(from(proposal.validationReport, "relation_target_editable")[0]?.severity).toBe(
      "error",
    );
  });
});

describe("regla relation_edit_is_a_change", () => {
  it("pasa si el tipo cambia de verdad", async () => {
    const created = await mergeNow((await proposeRelation()).id);
    const proposal = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "relates_to" },
    });
    expect(from(proposal.validationReport, "relation_edit_is_a_change")).toHaveLength(0);
  });

  it("da error si el tipo propuesto es el que ya tiene", async () => {
    const created = await mergeNow((await proposeRelation()).id);
    const proposal = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "depends_on" },
    });

    const violations = from(proposal.validationReport, "relation_edit_is_a_change");
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
  });

  it("cuenta anadir evidencia como cambio, aunque el tipo no varie", async () => {
    const created = await mergeNow((await proposeRelation()).id);
    const proposal = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "depends_on", evidence: [{ sourceId: fx.sourceId }] },
    });
    expect(from(proposal.validationReport, "relation_edit_is_a_change")).toHaveLength(0);
  });
});

describe("regla relation_has_evidence", () => {
  it("no avisa si la relacion trae fuente", async () => {
    const proposal = await proposeRelation({ evidence: [{ sourceId: fx.sourceId }] });
    expect(from(proposal.validationReport, "relation_has_evidence")).toHaveLength(0);
  });

  it("avisa sin bloquear si se publicaria sin respaldo", async () => {
    const proposal = await proposeRelation();
    const violations = from(proposal.validationReport, "relation_has_evidence");

    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("warning");
    expect(proposal.validationReport?.ok).toBe(true);
  });
});

describe("regla relation_evidence_sources_exist", () => {
  it("pasa si la fuente existe", async () => {
    const proposal = await proposeRelation({ evidence: [{ sourceId: fx.sourceId }] });
    expect(from(proposal.validationReport, "relation_evidence_sources_exist")).toHaveLength(0);
  });

  it("da error si la fuente no existe", async () => {
    const proposal = await proposeRelation({
      evidence: [{ sourceId: "11111111-2222-3333-4444-555555555555" }],
    });
    expect(
      from(proposal.validationReport, "relation_evidence_sources_exist")[0]?.severity,
    ).toBe("error");
  });
});

describe("merge de una relacion", () => {
  it("crea identidad, version 1 publicada, head y evento", async () => {
    const proposal = await proposeRelation({ evidence: [{ sourceId: fx.sourceId }] });
    const result = await mergeNow(proposal.id);

    expect(result.merged.entityType).toBe("relation");
    expect(result.merged.versionNum).toBe(1);
    expect(result.merged.status).toBe("published");
    expect(result.merged.fromVersionId).toBeNull();
    expect(result.merged.relation).toEqual({
      sourceSlug: "alfa",
      relationType: "depends_on",
      targetSlug: "beta",
    });

    const detail = await getRelationDetail(db, fx.domainId, result.merged.entityId);
    expect(detail.source.slug).toBe("alfa");
    expect(detail.target.slug).toBe("beta");
    expect(detail.sources).toHaveLength(1);

    const events = await db
      .selectFrom("graph_event")
      .select(["entity_type", "to_version_id"])
      .where("entity_type", "=", "relation")
      .execute();
    expect(events).toHaveLength(1);
    expect(events[0]?.to_version_id).toBe(result.merged.toVersionId);
  });

  it("anota en la propuesta a que relacion dio lugar", async () => {
    const proposal = await proposeRelation();
    const result = await mergeNow(proposal.id);

    const stored = await getProposalDetail(proposal.id, fx.users.reviewer);
    expect(stored.targetRelationId).toBe(result.merged.entityId);
    expect(stored.status).toBe("merged");
  });

  it("atribuye la version al autor de la propuesta, no a quien fusiona", async () => {
    const proposal = await proposeRelation({}, fx.users.otherAuthor);
    const result = await mergeNow(proposal.id);

    const detail = await getRelationDetail(db, fx.domainId, result.merged.entityId);
    expect(detail.createdBy.username).toBe("otro_autor");
  });

  it("el autor no puede fusionar su propia relacion", async () => {
    const proposal = await createProposal(fx.users.admin, {
      kind: "create_relation",
      payload: {
        domain: fx.domainCode,
        sourceSlug: "alfa",
        relationType: "depends_on",
        targetSlug: "beta",
      },
    });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });

    const failure = await failsWith(() => mergeProposal(proposal.id, fx.users.admin));
    expect(failure.status).toBe(403);
  });
});

describe("merge de una reclasificacion", () => {
  it("crea la v2 con el tipo nuevo, conservando los extremos, sin tocar la v1", async () => {
    const created = await mergeNow((await proposeRelation()).id);

    const edit = await createProposal(fx.users.otherAuthor, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "relates_to" },
    });
    const result = await mergeNow(edit.id);

    expect(result.merged.versionNum).toBe(2);
    expect(result.merged.relation?.relationType).toBe("relates_to");
    // Los extremos se arrastran: no son editables.
    expect(result.merged.relation?.sourceSlug).toBe("alfa");
    expect(result.merged.relation?.targetSlug).toBe("beta");

    const versions = await listRelationVersions(db, created.merged.entityId);
    expect(versions).toHaveLength(2);
    expect(versions[0]).toMatchObject({ versionNum: 2, isCurrent: true });
    expect(versions[0]?.type.code).toBe("relates_to");
    // La v1 sigue exactamente como estaba.
    expect(versions[1]).toMatchObject({ versionNum: 1, isCurrent: false });
    expect(versions[1]?.type.code).toBe("depends_on");
  });

  it("arrastra la evidencia a la version nueva", async () => {
    const created = await mergeNow(
      (await proposeRelation({ evidence: [{ sourceId: fx.sourceId }] })).id,
    );
    const edit = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "relates_to" },
    });
    const result = await mergeNow(edit.id);

    const detail = await getRelationDetail(db, fx.domainId, created.merged.entityId);
    expect(detail.versionNum).toBe(2);
    expect(detail.sources).toHaveLength(1);

    // Y la de la v1 sigue en su sitio.
    const old = await db
      .selectFrom("evidence")
      .select("id")
      .where("relation_version_id", "=", result.merged.fromVersionId!)
      .execute();
    expect(old).toHaveLength(1);
  });
});

describe("merge de una deprecacion", () => {
  it("deja el head en deprecated y la saca del grafo publicado", async () => {
    const created = await mergeNow((await proposeRelation()).id);

    const deprecate = await createProposal(fx.users.author, {
      kind: "deprecate_relation",
      targetRelationId: created.merged.entityId,
      payload: { reason: "Se afirmo por error y no se sostiene con fuentes." },
    });
    const result = await mergeNow(deprecate.id);

    expect(result.merged.status).toBe("deprecated");
    expect(result.merged.versionNum).toBe(2);

    const published = await listRelations(db, fx.domainId, {
      status: "published",
      limit: 50,
      offset: 0,
    });
    expect(published.total).toBe(0);

    // Pero la historia sigue ahi.
    const all = await listRelations(db, fx.domainId, { limit: 50, offset: 0 });
    expect(all.total).toBe(1);
    expect(all.items[0]?.status).toBe("deprecated");
  });

  /**
   * Con el estado `superseded`, deprecar SI libera el trio: la version que lo
   * ocupaba deja de estar publicada, y uniq_published_relation solo ve las
   * vigentes. Antes de la migracion 0002 esto era imposible.
   */
  it("deprecar libera el trio: se puede volver a afirmar la misma arista", async () => {
    const created = await mergeNow((await proposeRelation()).id);
    const deprecate = await createProposal(fx.users.author, {
      kind: "deprecate_relation",
      targetRelationId: created.merged.entityId,
      payload: { reason: "Se afirmo por error y no se sostiene con fuentes." },
    });
    await mergeNow(deprecate.id);

    const again = await mergeNow((await proposeRelation()).id);
    expect(again.merged.status).toBe("published");
    // Es una relacion nueva: la deprecada sigue en la historia con la suya.
    expect(again.merged.entityId).not.toBe(created.merged.entityId);

    const published = await listRelations(db, fx.domainId, {
      status: "published",
      limit: 50,
      offset: 0,
    });
    expect(published.total).toBe(1);
  });
});

/**
 * Semantica de estados introducida por la migracion 0002.
 *
 * `published` significa VIGENTE, no "lo estuvo alguna vez". Estos tests fijan las
 * tres cosas que eso desbloquea, que antes eran imposibles.
 */
describe("estado superseded", () => {
  it("al crear una version nueva, la anterior pasa de published a superseded", async () => {
    const created = await mergeNow((await proposeRelation()).id);
    const edit = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "relates_to" },
    });
    const result = await mergeNow(edit.id);

    const versions = await db
      .selectFrom("relation_version")
      .select(["version_num", "status"])
      .where("relation_id", "=", created.merged.entityId)
      .orderBy("version_num", "asc")
      .execute();

    expect(versions).toEqual([
      { version_num: 1, status: "superseded" },
      { version_num: 2, status: "published" },
    ]);
    expect(result.merged.fromVersionId).toBe(created.merged.toVersionId);
  });

  it("una entidad no puede tener dos versiones publicadas a la vez", async () => {
    const created = await mergeNow((await proposeRelation()).id);
    const edit = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "relates_to" },
    });
    await mergeNow(edit.id);

    const published = await db
      .selectFrom("relation_version")
      .select("id")
      .where("relation_id", "=", created.merged.entityId)
      .where("status", "=", "published")
      .execute();
    expect(published).toHaveLength(1);
  });

  it("anadir solo una fuente a una relacion ya es posible", async () => {
    const created = await mergeNow((await proposeRelation()).id);

    const edit = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { evidence: [{ sourceId: fx.sourceId }] },
    });
    const result = await mergeNow(edit.id);

    expect(result.merged.versionNum).toBe(2);
    // El trio no cambia: sigue siendo la misma afirmacion, ahora respaldada.
    expect(result.merged.relation).toEqual({
      sourceSlug: "alfa",
      relationType: "depends_on",
      targetSlug: "beta",
    });

    const detail = await getRelationDetail(db, fx.domainId, created.merged.entityId);
    expect(detail.sources).toHaveLength(1);
  });

  it("volver a un tipo ya usado antes ya es posible", async () => {
    const created = await mergeNow((await proposeRelation()).id);

    // depends_on -> relates_to
    const away = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "relates_to" },
    });
    await mergeNow(away.id);

    // relates_to -> depends_on, que ya uso la v1
    const back = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "depends_on" },
    });
    const result = await mergeNow(back.id);

    expect(result.merged.versionNum).toBe(3);
    expect(result.merged.relation?.relationType).toBe("depends_on");

    const versions = await listRelationVersions(db, created.merged.entityId);
    expect(versions.map((v) => [v.versionNum, v.type.code, v.status])).toEqual([
      [3, "depends_on", "published"],
      [2, "relates_to", "superseded"],
      [1, "depends_on", "superseded"],
    ]);
  });

  it("el head nunca apunta a una version superseded", async () => {
    const created = await mergeNow((await proposeRelation()).id);
    const edit = await createProposal(fx.users.author, {
      kind: "edit_relation",
      targetRelationId: created.merged.entityId,
      payload: { relationType: "relates_to" },
    });
    await mergeNow(edit.id);

    const head = await db
      .selectFrom("relation_head as h")
      .innerJoin("relation_version as rv", "rv.id", "h.current_version_id")
      .select("rv.status")
      .where("h.relation_id", "=", created.merged.entityId)
      .executeTakeFirstOrThrow();
    expect(head.status).toBe("published");
  });
});

describe("revalidacion al fusionar una relacion", () => {
  it("bloquea el merge si un extremo se depreco entre la aprobacion y el merge", async () => {
    const proposal = await proposeRelation({ targetSlug: "gamma" });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });

    // Otra propuesta depreca gamma y se fusiona antes.
    const deprecate = await createProposal(fx.users.otherAuthor, {
      kind: "deprecate_concept",
      domain: fx.domainCode,
      targetSlug: "gamma",
      payload: { reason: "Resulto ser un duplicado de otro concepto." },
    });
    await mergeNow(deprecate.id);

    const failure = await failsWith(() => mergeProposal(proposal.id, fx.users.reviewer));
    expect(failure.status).toBe(422);
    expect(failure.code).toBe("validation_blocked");

    // El informe sobrevive al rollback.
    const stored = await getProposalDetail(proposal.id, fx.users.reviewer);
    expect(stored.status).toBe("approved");
    expect(stored.validationReport?.errorCount).toBe(1);

    const relations = await db.selectFrom("relation").selectAll().execute();
    expect(relations).toHaveLength(0);
  });

  /**
   * Dos propuestas para el mismo trio, ambas limpias al abrirse. La segunda se
   * aprueba con un informe ya rancio (la primera se fusiono despues de validarla),
   * asi que quien la corta es la revalidacion del merge.
   *
   * Sale como 422 con el informe, no como el 409 de assertTripleAvailable: desde
   * la fase 4 la regla relation_not_duplicated lo detecta antes de llegar ahi. El
   * 409 sigue existiendo como ultima linea de defensa, ya inalcanzable por el
   * camino normal.
   */
  it("el duplicado exacto se corta al fusionar, con el informe de la regla", async () => {
    const first = await proposeRelation();
    const second = await proposeRelation({}, fx.users.otherAuthor);

    await mergeNow(first.id);

    const failure = await failsWith(() => mergeNow(second.id));
    expect(failure.status).toBe(422);
    expect(failure.code).toBe("validation_blocked");

    const stored = await getProposalDetail(second.id, fx.users.reviewer);
    const duplicate = (stored.validationReport?.violations ?? []).find(
      (v) => v.rule === "relation_not_duplicated",
    );
    expect(duplicate?.severity).toBe("error");
    expect(duplicate?.message).toContain("alfa depends_on beta");

    // Solo se creo una: el segundo merge no dejo nada a medias.
    const relations = await db.selectFrom("relation_head").selectAll().execute();
    expect(relations).toHaveLength(1);
  });
});

describe("lectura del grafo", () => {
  it("el articulo de un concepto ve sus aristas en ambas direcciones", async () => {
    await mergeNow((await proposeRelation()).id);
    await mergeNow((await proposeRelation({ sourceSlug: "gamma", targetSlug: "beta" })).id);

    const beta = await getConceptDetail(db, fx.domainId, "beta");
    expect(beta.relations).toHaveLength(2);
    expect(beta.relations.every((r) => r.direction === "incoming")).toBe(true);
    expect(beta.relations.map((r) => r.other.slug).sort()).toEqual(["alfa", "gamma"]);

    const alfa = await getConceptDetail(db, fx.domainId, "alfa");
    expect(alfa.relations).toHaveLength(1);
    expect(alfa.relations[0]?.direction).toBe("outgoing");
    // La etiqueta inversa permite escribir "es requerido por" en la otra punta.
    expect(alfa.relations[0]?.type.inverseLabel).toBe("Es dependencia de");
  });

  it("el articulo no muestra aristas deprecadas", async () => {
    const created = await mergeNow((await proposeRelation()).id);
    const deprecate = await createProposal(fx.users.author, {
      kind: "deprecate_relation",
      targetRelationId: created.merged.entityId,
      payload: { reason: "Se afirmo por error y no se sostiene con fuentes." },
    });
    await mergeNow(deprecate.id);

    const alfa = await getConceptDetail(db, fx.domainId, "alfa");
    expect(alfa.relations).toHaveLength(0);
  });

  it("el grafo devuelve nodos, aristas y el grado de cada nodo", async () => {
    await mergeNow((await proposeRelation()).id);
    await mergeNow((await proposeRelation({ targetSlug: "gamma" })).id);

    const graph = await getDomainGraph(db, fx.domainId);
    expect(graph.nodes).toHaveLength(3);
    expect(graph.edges).toHaveLength(2);

    const alfa = graph.nodes.find((n) => n.slug === "alfa");
    expect(alfa?.degree).toBe(2);
    expect(graph.nodes.find((n) => n.slug === "beta")?.degree).toBe(1);
  });

  it("filtra las aristas por tipo y por concepto", async () => {
    await mergeNow((await proposeRelation()).id);
    await mergeNow(
      (await proposeRelation({ sourceSlug: "gamma", relationType: "relates_to" })).id,
    );

    const byType = await listRelations(db, fx.domainId, {
      type: "relates_to",
      limit: 50,
      offset: 0,
    });
    expect(byType.total).toBe(1);
    expect(byType.items[0]?.source.slug).toBe("gamma");

    const byConcept = await listRelations(db, fx.domainId, {
      concept: "beta",
      limit: 50,
      offset: 0,
    });
    expect(byConcept.total).toBe(2);
  });
});
