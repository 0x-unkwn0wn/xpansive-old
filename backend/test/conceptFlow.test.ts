/**
 * Flujo completo de una propuesta de concepto: apertura, revision, merge y sus
 * garantias sobre el grafo.
 *
 * Lo que se protege aqui son los principios 3, 4 y 6: nada entra sin revision,
 * nunca se edita in-place, y la revision la hace otra persona.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db } from "../src/db/client.js";
import { mergeProposal } from "../src/engine/merge.js";
import { getConceptDetail, getCurrentVersion } from "../src/engine/concepts.js";
import {
  createProposal,
  getProposalDetail,
  updateProposalPayload,
} from "../src/engine/proposals.js";
import { submitReview } from "../src/engine/reviews.js";
import { AppError } from "../src/lib/errors.js";
import {
  createPayload,
  publishConcept,
  publishRelation,
  setupFixtures,
  type Fixtures,
} from "./helpers/fixtures.js";

let fx: Fixtures;

beforeEach(async () => {
  fx = await setupFixtures();
});

afterAll(async () => {
  await closeDb();
});

/** Captura el AppError de una operacion que debe fallar. */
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

async function openCreateProposal(overrides: Record<string, unknown> = {}) {
  return createProposal(fx.users.author, {
    kind: "create_concept",
    payload: createPayload(fx, overrides),
  });
}

describe("apertura de propuestas", () => {
  it("nace en open y con el informe de validacion ya hecho", async () => {
    const proposal = await openCreateProposal();

    expect(proposal.status).toBe("open");
    expect(proposal.validationReport).not.toBeNull();
    expect(proposal.validationReport?.rulesRun.length).toBeGreaterThan(0);
  });

  it("no deja rastro en el grafo: solo existe la propuesta", async () => {
    await openCreateProposal({ slug: "todavia-no" });

    const concepts = await db.selectFrom("concept").selectAll().execute();
    const events = await db.selectFrom("graph_event").selectAll().execute();
    expect(concepts).toHaveLength(0);
    expect(events).toHaveLength(0);
  });

  it("rechaza un payload sin la forma esperada antes de escribir nada", async () => {
    const failure = await failsWith(() =>
      createProposal(fx.users.author, {
        kind: "create_concept",
        payload: { slug: "MAYUSCULAS", name: "X", kind: "widget" },
      }),
    );

    expect(failure.status).toBe(400);
    const proposals = await db.selectFrom("proposal").selectAll().execute();
    expect(proposals).toHaveLength(0);
  });

  it("exige domain y targetSlug en una edicion", async () => {
    const failure = await failsWith(() =>
      createProposal(fx.users.author, {
        kind: "edit_concept",
        payload: { summary: "Un resumen cualquiera y suficientemente largo." },
      }),
    );
    expect(failure.status).toBe(400);
  });

  it("da 404 si el concepto objetivo no existe", async () => {
    const failure = await failsWith(() =>
      createProposal(fx.users.author, {
        kind: "edit_concept",
        payload: { summary: "Un resumen cualquiera y suficientemente largo." },
        targetSlug: "no-existe",
      }),
    );
    expect(failure.status).toBe(404);
  });
});

describe("permisos de revision", () => {
  it("un contributor no puede revisar", async () => {
    const proposal = await openCreateProposal();
    const failure = await failsWith(() =>
      submitReview(proposal.id, fx.users.otherAuthor, {
        decision: "approve",
        comment: undefined,
      }),
    );

    expect(failure.status).toBe(403);
    expect(failure.message).toContain("contributor");
  });

  it("el autor no puede revisar su propia propuesta ni siendo admin", async () => {
    const proposal = await createProposal(fx.users.admin, {
      kind: "create_concept",
      payload: createPayload(fx, { slug: "de-la-jefa" }),
    });

    const failure = await failsWith(() =>
      submitReview(proposal.id, fx.users.admin, {
        decision: "approve",
        comment: undefined,
      }),
    );
    expect(failure.status).toBe(403);
  });

  it("el autor tampoco puede fusionarla", async () => {
    const proposal = await createProposal(fx.users.admin, {
      kind: "create_concept",
      payload: createPayload(fx, { slug: "otra-de-la-jefa" }),
    });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });

    const failure = await failsWith(() => mergeProposal(proposal.id, fx.users.admin));
    expect(failure.status).toBe(403);
  });

  it("un revisor si puede", async () => {
    const proposal = await openCreateProposal();
    const reviewed = await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: "Adelante.",
    });

    expect(reviewed.status).toBe("approved");
    expect(reviewed.reviews).toHaveLength(1);
    expect(reviewed.reviews[0]?.reviewer.username).toBe("revisor");
  });
});

describe("validacion como puerta a la revision", () => {
  it("no se puede aprobar con errores de validacion", async () => {
    await publishConcept(fx, { slug: "tomado" });
    const proposal = await openCreateProposal({ slug: "tomado" });
    expect(proposal.validationReport?.ok).toBe(false);

    const failure = await failsWith(() =>
      submitReview(proposal.id, fx.users.reviewer, {
        decision: "approve",
        comment: undefined,
      }),
    );
    expect(failure.status).toBe(409);
  });

  it("si se puede rechazar con errores: no hay que arreglar lo que se descarta", async () => {
    await publishConcept(fx, { slug: "tomado" });
    const proposal = await openCreateProposal({ slug: "tomado" });

    const reviewed = await submitReview(proposal.id, fx.users.reviewer, {
      decision: "reject",
      comment: "El slug ya existe.",
    });
    expect(reviewed.status).toBe("rejected");
  });
});

describe("ciclo de cambios pedidos", () => {
  it("pedir cambios, corregir y aprobar: la decision del revisor se actualiza, no se duplica", async () => {
    const proposal = await openCreateProposal({ slug: "iterado", name: "Primera version" });

    const afterRequest = await submitReview(proposal.id, fx.users.reviewer, {
      decision: "request_changes",
      comment: "Mejora el resumen.",
    });
    expect(afterRequest.status).toBe("changes_requested");

    const afterPatch = await updateProposalPayload(
      proposal.id,
      fx.users.author,
      createPayload(fx, {
        slug: "iterado",
        name: "Segunda version",
        summary: "Resumen mejorado tras la revision, con mas detalle del que habia.",
      }),
    );
    expect(afterPatch.status).toBe("open");
    expect(afterPatch.validationReport?.ok).toBe(true);

    const afterApprove = await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: "Ahora si.",
    });
    expect(afterApprove.status).toBe("approved");
    expect(afterApprove.reviews).toHaveLength(1);
    expect(afterApprove.reviews[0]?.decision).toBe("approve");
  });

  it("solo el autor (o un admin) puede tocar el payload", async () => {
    const proposal = await openCreateProposal();
    const failure = await failsWith(() =>
      updateProposalPayload(proposal.id, fx.users.otherAuthor, createPayload(fx)),
    );
    expect(failure.status).toBe(403);
  });

  it("una propuesta fusionada ya no admite cambios en el payload", async () => {
    const proposal = await openCreateProposal({ slug: "cerrada" });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    await mergeProposal(proposal.id, fx.users.reviewer);

    const failure = await failsWith(() =>
      updateProposalPayload(proposal.id, fx.users.author, createPayload(fx, { slug: "cerrada" })),
    );
    expect(failure.status).toBe(409);
  });
});

describe("merge de una creacion", () => {
  it("solo fusiona propuestas aprobadas", async () => {
    const proposal = await openCreateProposal();
    const failure = await failsWith(() =>
      mergeProposal(proposal.id, fx.users.reviewer),
    );

    expect(failure.status).toBe(409);
    expect(failure.message).toContain("aprobadas");
  });

  it("crea identidad, version 1 publicada, head y evento", async () => {
    const proposal = await openCreateProposal({
      slug: "publicado",
      name: "Publicado",
      evidence: [{ sourceId: fx.sourceId }],
    });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    const result = await mergeProposal(proposal.id, fx.users.reviewer);

    expect(result.merged.versionNum).toBe(1);
    expect(result.merged.status).toBe("published");
    expect(result.merged.fromVersionId).toBeNull();
    expect(result.proposal.status).toBe("merged");

    const detail = await getConceptDetail(db, "publicado");
    expect(detail.versionNum).toBe(1);
    expect(detail.sources).toHaveLength(1);

    const events = await db.selectFrom("graph_event").selectAll().execute();
    expect(events).toHaveLength(1);
    expect(events[0]?.entity_type).toBe("concept");
    expect(events[0]?.to_version_id).toBe(result.merged.toVersionId);
  });

  it("atribuye la version al autor de la propuesta, no a quien la fusiona", async () => {
    const proposal = await openCreateProposal({ slug: "credito" });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    await mergeProposal(proposal.id, fx.users.reviewer);

    const detail = await getConceptDetail(db, "credito");
    expect(detail.createdBy.username).toBe("autor");
  });

  it("anota en la propuesta a que concepto dio lugar", async () => {
    const proposal = await openCreateProposal({ slug: "trazable" });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    const result = await mergeProposal(proposal.id, fx.users.reviewer);

    const stored = await getProposalDetail(proposal.id, fx.users.reviewer);
    expect(stored.targetConceptId).toBe(result.merged.entityId);
    expect(stored.targetConceptSlug).toBe("trazable");
  });

  it("crea la fuente nueva declarada en el payload solo al fusionar", async () => {
    const proposal = await openCreateProposal({
      slug: "con-fuente-nueva",
      evidence: [
        {
          source: {
            title: "Especificacion inventada",
            url: "https://example.test/nueva",
            sourceType: "official_doc",
          },
        },
      ],
    });

    // Antes del merge la fuente no debe existir: una propuesta rechazada no
    // deberia dejar filas sueltas.
    const before = await db
      .selectFrom("source")
      .select("id")
      .where("title", "=", "Especificacion inventada")
      .execute();
    expect(before).toHaveLength(0);

    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    await mergeProposal(proposal.id, fx.users.reviewer);

    const detail = await getConceptDetail(db, "con-fuente-nueva");
    expect(detail.sources.map((s) => s.title)).toContain("Especificacion inventada");
  });
});

describe("merge de una edicion", () => {
  async function publishThenEdit(payload: Record<string, unknown>) {
    await publishConcept(fx, {
      slug: "evoluciona",
      name: "Nombre v1",
      summary: "Resumen v1.",
      withEvidenceFrom: fx.sourceId,
    });

    const proposal = await createProposal(fx.users.otherAuthor, {
      kind: "edit_concept",
      payload,
      targetSlug: "evoluciona",
    });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    return mergeProposal(proposal.id, fx.users.reviewer);
  }

  it("crea la version 2 y mueve el head sin tocar la version 1", async () => {
    const result = await publishThenEdit({ name: "Nombre v2" });

    expect(result.merged.versionNum).toBe(2);
    expect(result.merged.fromVersionId).not.toBeNull();

    const versions = await db
      .selectFrom("concept_version")
      .select(["version_num", "name", "status"])
      .where("concept_id", "=", result.merged.entityId)
      .orderBy("version_num", "asc")
      .execute();

    expect(versions).toHaveLength(2);
    // La v1 sigue exactamente como estaba: las versiones son historia inmutable.
    expect(versions[0]).toMatchObject({ version_num: 1, name: "Nombre v1" });
    expect(versions[1]).toMatchObject({ version_num: 2, name: "Nombre v2" });

    const current = await getCurrentVersion(db, result.merged.entityId);
    expect(current?.versionId).toBe(result.merged.toVersionId);
  });

  it("arrastra los campos que la propuesta no toca", async () => {
    const result = await publishThenEdit({ name: "Nombre v2" });
    const current = await getCurrentVersion(db, result.merged.entityId);

    // El resumen no venia en el payload: se hereda de la v1.
    expect(current?.summary).toBe("Resumen v1.");
  });

  it("arrastra la evidencia a la version nueva", async () => {
    const result = await publishThenEdit({ name: "Nombre v2" });
    const detail = await getConceptDetail(db, "evoluciona");

    expect(detail.versionNum).toBe(2);
    expect(detail.sources).toHaveLength(1);

    // Y la de la v1 sigue en su sitio.
    const oldEvidence = await db
      .selectFrom("evidence")
      .select("id")
      .where("concept_version_id", "=", result.merged.fromVersionId!)
      .execute();
    expect(oldEvidence).toHaveLength(1);
  });

  it("no duplica una fuente que ya venia arrastrada", async () => {
    const result = await publishThenEdit({
      name: "Nombre v2",
      evidence: [{ sourceId: fx.sourceId }],
    });

    const evidence = await db
      .selectFrom("evidence")
      .select("id")
      .where("concept_version_id", "=", result.merged.toVersionId)
      .execute();
    expect(evidence).toHaveLength(1);
  });

  it("el slug no cambia nunca: es la identidad publica", async () => {
    const result = await publishThenEdit({ name: "Nombre v2" });
    expect(result.merged.concept?.slug).toBe("evoluciona");
  });
});

describe("edicion localizada", () => {
  it("corrige EN sin modificar ES y conserva la marca manual", async () => {
    const published = await publishConcept(fx, {
      slug: "solicitud", name: "solicitud", summary: "Una solicitud.",
    });
    await db.insertInto("concept_version_translation").values({
      concept_version_id: published.versionId, locale: "en", name: "petition",
      aliases: [], summary: "A petition.", body: null, status: "published",
      source_hash: "source-v1", translated_by: "machine", manually_edited: false,
    }).execute();

    const proposal = await createProposal(fx.users.otherAuthor, {
      kind: "edit_concept", targetSlug: "solicitud", contentLocale: "en",
      payload: { locale: "en", name: "request" },
    });
    expect(proposal.contentLocale).toBe("en");
    expect(proposal.diff.changes).toContainEqual(expect.objectContaining({
      field: "name", before: "petition", after: "request",
    }));
    expect(proposal.diff.changes).not.toContainEqual(expect.objectContaining({ before: "solicitud" }));
    await submitReview(proposal.id, fx.users.reviewer, { decision: "approve", comment: undefined });
    await mergeProposal(proposal.id, fx.users.reviewer);

    const spanish = await db.selectFrom("concept_version").select("name").where("id", "=", published.versionId).executeTakeFirstOrThrow();
    const english = await db.selectFrom("concept_version_translation").select(["name", "status", "manually_edited", "manual_fields"])
      .where("concept_version_id", "=", published.versionId).where("locale", "=", "en").executeTakeFirstOrThrow();
    expect(spanish.name).toBe("solicitud");
    expect(english).toMatchObject({ name: "request", status: "manual", manually_edited: true, manual_fields: ["name"] });
    const memory = await db.selectFrom("translation_glossary").select("target_text")
      .where("source_locale", "=", "es").where("target_locale", "=", "en")
      .where("source_text", "=", "solicitud").executeTakeFirstOrThrow();
    expect(memory.target_text).toBe("request");
  });

  it("conserva una traduccion manual como needs_review al cambiar ES", async () => {
    const published = await publishConcept(fx, { slug: "cambio", name: "Solicitud", summary: "Original." });
    await db.insertInto("concept_version_translation").values({
      concept_version_id: published.versionId, locale: "en", name: "Change request",
      aliases: [], summary: "Original.", body: null, status: "manual",
      source_hash: "source-v1", translated_by: fx.users.author.id, manually_edited: true,
      manual_fields: ["name"],
    }).execute();
    const proposal = await createProposal(fx.users.otherAuthor, {
      kind: "edit_concept", targetSlug: "cambio", contentLocale: "es",
      payload: { locale: "es", name: "Solicitud de contenido" },
    });
    await submitReview(proposal.id, fx.users.reviewer, { decision: "approve", comment: undefined });
    const result = await mergeProposal(proposal.id, fx.users.reviewer);
    const english = await db.selectFrom("concept_version_translation").select(["name", "status", "manually_edited", "manual_fields"])
      .where("concept_version_id", "=", result.merged.toVersionId).where("locale", "=", "en").executeTakeFirstOrThrow();
    expect(english).toMatchObject({ name: "Change request", status: "needs_review", manually_edited: true, manual_fields: ["name"] });
  });
});

describe("merge de una deprecacion", () => {
  it("deja el head en una version deprecated, conservando el contenido", async () => {
    await publishConcept(fx, {
      slug: "a-deprecar",
      name: "Se va",
      withEvidenceFrom: fx.sourceId,
    });

    const proposal = await createProposal(fx.users.author, {
      kind: "deprecate_concept",
      payload: { reason: "Sustituido por algo mejor y con mejor soporte." },
      targetSlug: "a-deprecar",
    });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    const result = await mergeProposal(proposal.id, fx.users.reviewer);

    expect(result.merged.status).toBe("deprecated");
    expect(result.merged.versionNum).toBe(2);

    const detail = await getConceptDetail(db, "a-deprecar");
    expect(detail.status).toBe("deprecated");
    expect(detail.name).toBe("Se va");
    // Se conservan las fuentes: deprecar no borra la historia.
    expect(detail.sources).toHaveLength(1);
  });
});

describe("revalidacion al fusionar", () => {
  it("bloquea el merge si el grafo cambio desde la aprobacion, y guarda el informe", async () => {
    // Dos propuestas para el mismo slug nuevo, ambas validas al abrirse.
    const first = await createProposal(fx.users.author, {
      kind: "create_concept",
      payload: createPayload(fx, { slug: "carrera", name: "Primera" }),
    });
    const second = await createProposal(fx.users.otherAuthor, {
      kind: "create_concept",
      payload: createPayload(fx, { slug: "carrera", name: "Segunda" }),
    });

    expect(first.validationReport?.ok).toBe(true);
    expect(second.validationReport?.ok).toBe(true);

    for (const proposal of [first, second]) {
      await submitReview(proposal.id, fx.users.reviewer, {
        decision: "approve",
        comment: undefined,
      });
    }

    await mergeProposal(first.id, fx.users.reviewer);

    const failure = await failsWith(() =>
      mergeProposal(second.id, fx.users.reviewer),
    );
    expect(failure.status).toBe(422);
    expect(failure.code).toBe("validation_blocked");

    // El informe sobrevive al rollback de la transaccion abortada.
    const stored = await getProposalDetail(second.id, fx.users.reviewer);
    expect(stored.status).toBe("approved");
    expect(stored.validationReport?.errorCount).toBe(1);
    expect(stored.validationReport?.violations[0]?.rule).toBe("concept_slug_available");

    // Y el grafo se queda con un solo concepto: la carrera la gano el primero.
    const concepts = await db
      .selectFrom("concept")
      .select("slug")
      .where("slug", "=", "carrera")
      .execute();
    expect(concepts).toHaveLength(1);
  });
});

describe("log de eventos", () => {
  it("numera los eventos de forma densa y creciente", async () => {
    for (const slug of ["uno", "dos", "tres"]) {
      const proposal = await openCreateProposal({ slug, name: slug });
      await submitReview(proposal.id, fx.users.reviewer, {
        decision: "approve",
        comment: undefined,
      });
      await mergeProposal(proposal.id, fx.users.reviewer);
    }

    const events = await db
      .selectFrom("graph_event")
      .select("event_seq")
      .orderBy("event_seq", "asc")
      .execute();

    expect(events.map((e) => Number(e.event_seq))).toEqual([1, 2, 3]);
  });

  /**
   * Sustituye a "cada dominio lleva su propia numeracion" (0012).
   *
   * Aquel test comprobaba que dos dominios arrancaban cada uno en 1, porque el
   * log estaba particionado y cada grafo debia poder reconstruirse solo. Con un
   * unico catalogo eso deja de tener sentido: hay una historia, y su numeracion
   * es una. Que la secuencia siga siendo DENSA es lo que sigue importando, y es
   * lo que se comprueba ahora al mezclar dos caminos de escritura.
   */
  it("la secuencia es unica para todo el grafo, venga de donde venga el merge", async () => {
    const proposal = await openCreateProposal({ slug: "por-el-flujo" });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    await mergeProposal(proposal.id, fx.users.reviewer);

    await publishConcept(fx, { slug: "por-fixture" });

    const events = await db
      .selectFrom("graph_event")
      .select("event_seq")
      .orderBy("event_seq", "asc")
      .execute();

    expect(events.map((e) => Number(e.event_seq))).toEqual([1, 2]);
  });
});

/**
 * Semantica de estados de la migracion 0002, aplicada tambien a conceptos:
 * `published` significa VIGENTE, no "lo estuvo alguna vez".
 */
describe("estado superseded en conceptos", () => {
  it("al editar, la version anterior pasa de published a superseded", async () => {
    await publishConcept(fx, { slug: "evoluciona", name: "v1" });
    const proposal = await createProposal(fx.users.otherAuthor, {
      kind: "edit_concept",
      payload: { name: "v2" },
      targetSlug: "evoluciona",
    });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    const result = await mergeProposal(proposal.id, fx.users.reviewer);

    const versions = await db
      .selectFrom("concept_version")
      .select(["version_num", "name", "status"])
      .where("concept_id", "=", result.merged.entityId)
      .orderBy("version_num", "asc")
      .execute();

    expect(versions).toEqual([
      { version_num: 1, name: "v1", status: "superseded" },
      { version_num: 2, name: "v2", status: "published" },
    ]);
  });

  it("un concepto no puede tener dos versiones publicadas a la vez", async () => {
    await publishConcept(fx, { slug: "unico", name: "v1" });
    for (const name of ["v2", "v3"]) {
      const proposal = await createProposal(fx.users.author, {
        kind: "edit_concept",
        payload: { name },
        targetSlug: "unico",
      });
      await submitReview(proposal.id, fx.users.reviewer, {
        decision: "approve",
        comment: undefined,
      });
      await mergeProposal(proposal.id, fx.users.reviewer);
    }

    const published = await db
      .selectFrom("concept_version as cv")
      .innerJoin("concept as c", "c.id", "cv.concept_id")
      .select("cv.id")
      .where("c.slug", "=", "unico")
      .where("cv.status", "=", "published")
      .execute();
    expect(published).toHaveLength(1);

    // El contenido de las versiones superadas sigue intacto: lo que cambia es su
    // estado editorial, no lo que dicen.
    const history = await db
      .selectFrom("concept_version as cv")
      .innerJoin("concept as c", "c.id", "cv.concept_id")
      .select(["cv.version_num", "cv.name", "cv.status"])
      .where("c.slug", "=", "unico")
      .orderBy("cv.version_num", "asc")
      .execute();
    expect(history).toEqual([
      { version_num: 1, name: "v1", status: "superseded" },
      { version_num: 2, name: "v2", status: "superseded" },
      { version_num: 3, name: "v3", status: "published" },
    ]);
  });

  it("deprecar deja la anterior superseded y el head en deprecated", async () => {
    await publishConcept(fx, { slug: "se-retira", name: "Se retira" });
    const proposal = await createProposal(fx.users.author, {
      kind: "deprecate_concept",
      payload: { reason: "Resulto ser un duplicado de otro concepto." },
      targetSlug: "se-retira",
    });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    const result = await mergeProposal(proposal.id, fx.users.reviewer);

    const versions = await db
      .selectFrom("concept_version")
      .select(["version_num", "status"])
      .where("concept_id", "=", result.merged.entityId)
      .orderBy("version_num", "asc")
      .execute();
    expect(versions).toEqual([
      { version_num: 1, status: "superseded" },
      { version_num: 2, status: "deprecated" },
    ]);

    const detail = await getConceptDetail(db, "se-retira");
    expect(detail.status).toBe("deprecated");
  });
});

describe("regla concept_deprecate_has_no_relations", () => {
  it("pasa si el concepto no tiene aristas publicadas", async () => {
    await publishConcept(fx, { slug: "suelto" });
    const proposal = await createProposal(fx.users.author, {
      kind: "deprecate_concept",
      payload: { reason: "Ya no aporta nada al dominio." },
      targetSlug: "suelto",
    });

    const violations = (proposal.validationReport?.violations ?? []).filter(
      (v) => v.rule === "concept_deprecate_has_no_relations",
    );
    expect(violations).toHaveLength(0);
    expect(proposal.validationReport?.ok).toBe(true);
  });

  it("bloquea y lista las aristas que hay que deprecar primero", async () => {
    await publishConcept(fx, { slug: "central" });
    await publishConcept(fx, { slug: "vecino" });
    await publishRelation(fx, {
      sourceSlug: "vecino",
      targetSlug: "central",
      typeCode: "depends_on",
    });

    const proposal = await createProposal(fx.users.author, {
      kind: "deprecate_concept",
      payload: { reason: "Se quiere retirar aunque tenga dependencias vivas." },
      targetSlug: "central",
    });

    const violations = (proposal.validationReport?.violations ?? []).filter(
      (v) => v.rule === "concept_deprecate_has_no_relations",
    );
    expect(violations).toHaveLength(1);
    expect(violations[0]?.severity).toBe("error");
    expect(violations[0]?.message).toContain("vecino depends_on central");

    // La lista va estructurada para que la UI pueda ofrecer la accion.
    const listed = violations[0]?.context?.["relations"] as Array<{ sourceSlug: string }>;
    expect(listed).toHaveLength(1);
    expect(listed[0]?.sourceSlug).toBe("vecino");

    // Y no se puede aprobar: no hay cascada automatica en el MVP.
    const failure = await failsWith(() =>
      submitReview(proposal.id, fx.users.reviewer, {
        decision: "approve",
        comment: undefined,
      }),
    );
    expect(failure.status).toBe(409);
  });

  it("cuenta las aristas en las dos direcciones", async () => {
    await publishConcept(fx, { slug: "central" });
    await publishConcept(fx, { slug: "entrante" });
    await publishConcept(fx, { slug: "saliente" });
    await publishRelation(fx, { sourceSlug: "entrante", targetSlug: "central" });
    await publishRelation(fx, { sourceSlug: "central", targetSlug: "saliente" });

    const proposal = await createProposal(fx.users.author, {
      kind: "deprecate_concept",
      payload: { reason: "Se quiere retirar aunque tenga dependencias vivas." },
      targetSlug: "central",
    });

    const violation = (proposal.validationReport?.violations ?? []).find(
      (v) => v.rule === "concept_deprecate_has_no_relations",
    );
    expect(violation?.context?.["relations"]).toHaveLength(2);
  });

  it("una arista deprecada ya no estorba", async () => {
    await publishConcept(fx, { slug: "central" });
    await publishConcept(fx, { slug: "vecino" });
    await publishRelation(fx, {
      sourceSlug: "vecino",
      targetSlug: "central",
      status: "deprecated",
    });

    const proposal = await createProposal(fx.users.author, {
      kind: "deprecate_concept",
      payload: { reason: "Sus dependencias ya se retiraron antes." },
      targetSlug: "central",
    });
    expect(proposal.validationReport?.ok).toBe(true);
  });
});
