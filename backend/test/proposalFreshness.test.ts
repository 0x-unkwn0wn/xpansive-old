import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb } from "../src/db/client.js";
import { mergeProposal } from "../src/engine/merge.js";
import { createProposal, getProposalDetail, rebaseProposal } from "../src/engine/proposals.js";
import { submitReview } from "../src/engine/reviews.js";
import { publishConcept, publishRelation, setupFixtures, type Fixtures } from "./helpers/fixtures.js";

let fx: Fixtures;
beforeEach(async () => { fx = await setupFixtures(); });
afterAll(async () => { await closeDb(); });

describe("diff y obsolescencia", () => {
  it("describe relaciones y rutas con nombres legibles", async () => {
    const source = await publishConcept(fx, { slug: "origen-diff", name: "Origen" });
    const target = await publishConcept(fx, { slug: "destino-diff", name: "Destino" });
    const relation = await createProposal(fx.users.author, { kind: "create_relation", payload: {
      sourceSlug: "origen-diff", relationType: "depends_on", targetSlug: "destino-diff",
    } });
    expect(relation.diff.changes).toContainEqual(expect.objectContaining({
      label: "Relacion", after: "origen-diff —depends_on→ destino-diff",
      relation: { sourceSlug: "origen-diff", targetSlug: "destino-diff", beforeTypeCode: null, afterTypeCode: "depends_on" },
    }));

    const route = await createProposal(fx.users.author, { kind: "create_path", payload: {
      domain: fx.domainCode, slug: "ruta-diff", title: "Ruta legible", description: "Descripcion",
      status: "published", blocks: [{ position: 1, title: "Primer bloque", intro: "Introduccion",
        concepts: [{ conceptId: source.conceptId, role: "primary", context: "", required: true },
          { conceptId: target.conceptId, role: "support", context: "", required: false }] }],
    } });
    const blocks = route.diff.changes.find((entry) => entry.field === "blocks")?.after;
    expect(blocks).toEqual([expect.stringContaining("Primer bloque — origen-diff, destino-diff (apoyo) (opcional)")]);
  });

  it("adjunta el trazo estructurado de la relacion al reclasificarla o retirarla", async () => {
    await publishConcept(fx, { slug: "origen-tipo", name: "Origen" });
    await publishConcept(fx, { slug: "destino-tipo", name: "Destino" });
    const { relationId } = await publishRelation(fx, {
      sourceSlug: "origen-tipo", targetSlug: "destino-tipo", typeCode: "depends_on",
    });

    // Cambiar el tipo trae el codigo de cada lado: el cliente dibuja el cable
    // de antes y el de despues sin tener que interpretar el texto.
    const edited = await createProposal(fx.users.author, {
      kind: "edit_relation", targetRelationId: relationId, payload: { relationType: "relates_to" },
    });
    expect(edited.diff.changes).toContainEqual(expect.objectContaining({
      field: "relationType", before: "depends_on", after: "relates_to",
      relation: { sourceSlug: "origen-tipo", targetSlug: "destino-tipo", beforeTypeCode: "depends_on", afterTypeCode: "relates_to" },
    }));

    // Retirarla no cambia el tipo: los dos lados del trazo son el mismo, y es
    // el estado el que pasa a "deprecated".
    const deprecated = await createProposal(fx.users.author, {
      kind: "deprecate_relation", targetRelationId: relationId,
      payload: { reason: "Motivo suficientemente largo para el parseo." },
    });
    expect(deprecated.diff.changes).toContainEqual(expect.objectContaining({
      field: "status", before: "published", after: "deprecated",
      relation: { sourceSlug: "origen-tipo", targetSlug: "destino-tipo", beforeTypeCode: "depends_on", afterTypeCode: "depends_on" },
    }));
  });

  it("presenta el antes/despues y bloquea una propuesta cuyo head avanzo", async () => {
    await publishConcept(fx, { slug: "base-diff", name: "Nombre original" });
    const first = await createProposal(fx.users.author, { kind: "edit_concept", targetSlug: "base-diff", payload: { summary: "Resumen fusionado por la primera propuesta." } });
    const second = await createProposal(fx.users.author, { kind: "edit_concept", targetSlug: "base-diff", payload: { name: "Nombre de la segunda" } });

    expect(second.diff.changes).toContainEqual(expect.objectContaining({ label: "Nombre", before: "Nombre original", after: "Nombre de la segunda" }));
    expect(second.versionState).toMatchObject({ baseVersionNum: 1, currentVersionNum: 1, isStale: false });

    await submitReview(first.id, fx.users.reviewer, { decision: "approve", comment: undefined });
    await submitReview(second.id, fx.users.reviewer, { decision: "approve", comment: undefined });
    await mergeProposal(first.id, fx.users.reviewer);

    const stale = await getProposalDetail(second.id, fx.users.author);
    expect(stale.versionState).toMatchObject({ baseVersionNum: 1, currentVersionNum: 2, isStale: true });
    expect(stale.canRebase).toBe(true);
    expect(stale.canMerge).toBe(false);
    await expect(mergeProposal(second.id, fx.users.reviewer)).rejects.toMatchObject({ status: 409, code: "conflict" });
  });

  it("permite rebasar explicitamente, revalida y vuelve a open", async () => {
    await publishConcept(fx, { slug: "rebase", name: "Original" });
    const first = await createProposal(fx.users.author, { kind: "edit_concept", targetSlug: "rebase", payload: { summary: "Primera edicion que avanza el head." } });
    const second = await createProposal(fx.users.author, { kind: "edit_concept", targetSlug: "rebase", payload: { name: "Nombre conservado tras rebase" } });
    await submitReview(first.id, fx.users.reviewer, { decision: "approve", comment: undefined });
    await submitReview(second.id, fx.users.reviewer, { decision: "approve", comment: undefined });
    await mergeProposal(first.id, fx.users.reviewer);

    const rebased = await rebaseProposal(second.id, fx.users.author);
    expect(rebased).toMatchObject({ status: "open", versionState: { baseVersionNum: 2, currentVersionNum: 2, isStale: false } });
    expect(rebased.validationReport?.ok).toBe(true);
  });
});
