import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { db, closeDb } from "../src/db/client.js";
import { analyzeAgentRoute, getAgentConcepts, getLearningPlan, resolveAgentConcepts } from "../src/engine/agentComposite.js";
import { resetSnapshotCache } from "../src/graph/snapshot.js";
import { publishConcept, publishRelation, publishRoute, setupFixtures, type Fixtures } from "./helpers/fixtures.js";

let fx: Fixtures;
beforeEach(async () => { fx = await setupFixtures(); resetSnapshotCache(); });
afterAll(async () => { await closeDb(); });

async function learningFixture() {
  await db.updateTable("relation_type").set({ semantic_direction: "forward", semantic_group: "dependency", in_dependencies: true, in_learning: true }).where("code", "=", "depends_on").execute();
  const linux = await publishConcept(fx, { slug: "linux", name: "Linux", summary: "Sistema operativo." });
  const docker = await publishConcept(fx, { slug: "docker", name: "Docker", summary: "Motor de contenedores." });
  const networking = await publishConcept(fx, { slug: "networking", name: "Redes", aliases: ["Networking"], summary: "Comunicación entre sistemas." });
  const containers = await publishConcept(fx, { slug: "containers", name: "Contenedores", summary: "Aislamiento de procesos." });
  const kubernetes = await publishConcept(fx, { slug: "kubernetes", name: "Kubernetes", aliases: ["K8s"], summary: "Orquestador de contenedores." });
  await publishRelation(fx, { sourceSlug: "kubernetes", targetSlug: "containers", typeCode: "depends_on" });
  const route = await publishRoute(fx, { domainId: fx.domainId, slug: "hacia-kubernetes", title: "Hacia Kubernetes", blocks: [
    { title: "Base", concepts: [{ conceptId: linux.conceptId }, { conceptId: networking.conceptId, role: "support" }] },
    { title: "Contenedores", concepts: [{ conceptId: containers.conceptId }, { conceptId: docker.conceptId, role: "support" }] },
    { title: "Orquestación", concepts: [{ conceptId: kubernetes.conceptId }] },
  ] });
  const version = await db.selectFrom("learning_path_head").select("current_version_id").where("path_id", "=", route.routeId).executeTakeFirstOrThrow();
  await db.insertInto("learning_path_outcome").values({ path_version_id: version.current_version_id, concept_id: kubernetes.conceptId, proficiency: "application" }).execute();
  return { linux, docker, networking, containers, kubernetes, route };
}

describe("operaciones compuestas para agentes", () => {
  it("resuelve aliases en lote e informa el origen de la coincidencia", async () => {
    await learningFixture();
    const result = await resolveAgentConcepts(db, ["K8s", "redes", "desconocido"], "es");
    expect(result.resolved).toEqual(expect.arrayContaining([
      expect.objectContaining({ term: "K8s", matchedBy: "alias", concept: expect.objectContaining({ slug: "kubernetes", summary: "Orquestador de contenedores." }) }),
      expect.objectContaining({ term: "redes", matchedBy: "localized_title", concept: expect.objectContaining({ slug: "networking" }) }),
    ]));
    expect(result.unresolved).toEqual([expect.objectContaining({ term: "desconocido" })]);
  });

  it("devuelve candidatos ante un alias ambiguo", async () => {
    await publishConcept(fx, { slug: "first", name: "Primero", aliases: ["Común"] });
    await publishConcept(fx, { slug: "second", name: "Segundo", aliases: ["Común"] });
    const result = await resolveAgentConcepts(db, ["Común"], "es");
    expect(result.ambiguous[0]).toMatchObject({ term: "Común", candidates: [{ matchedBy: "alias" }, { matchedBy: "alias" }] });
  });

  it("construye el caso Kubernetes en una respuesta autocontenida y auditable", async () => {
    await learningFixture();
    const result = await getLearningPlan(db, { target: "Kubernetes", known: ["Linux", "Docker", "Networking"] }, "es");
    expect(result).toMatchObject({ target: { slug: "kubernetes" }, coveragePolicy: "explicit_only", primaryRoute: { slug: "hacia-kubernetes" }, unresolvedKnownTerms: [] });
    expect(result.missingPrerequisites).toEqual(expect.arrayContaining([expect.objectContaining({ concept: expect.objectContaining({ slug: "containers", summary: "Aislamiento de procesos." }), evidence: expect.arrayContaining([expect.objectContaining({ source: "explicit_relation" })]) })]));
    if (!("recommendedOrder" in result) || result.recommendedOrder === undefined) throw new Error("El target debería resolverse");
    expect(result.recommendedOrder[0]).toEqual(expect.objectContaining({ score: expect.any(Number), signals: expect.any(Object) }));
  });

  it("batch conserva idioma y explicita desconocidos", async () => {
    const concept = await publishConcept(fx, { slug: "dns", name: "DNS", aliases: ["Sistema de nombres"], summary: "Resumen español." });
    await db.insertInto("concept_version_translation").values({ concept_version_id: concept.versionId, locale: "en", name: "DNS", aliases: ["Domain Name System"], summary: "English summary.", body: null, status: "published", source_hash: "test", translated_by: "test", manually_edited: false }).execute();
    const result = await getAgentConcepts(db, ["Domain Name System", "missing"], "en");
    expect(result.items).toEqual([expect.objectContaining({ slug: "dns", summary: "English summary." })]);
    expect(result.unresolved).toHaveLength(1);
  });

  it("clasifica saltos de ruta mediante reglas deterministas", async () => {
    const a = await publishConcept(fx, { slug: "a" }); const b = await publishConcept(fx, { slug: "b" });
    await publishRoute(fx, { domainId: fx.domainId, slug: "salto", blocks: [{ title: "A", concepts: [{ conceptId: a.conceptId }] }, { title: "B", concepts: [{ conceptId: b.conceptId }] }] });
    const result = await analyzeAgentRoute(db, "salto", "es");
    expect(result.discontinuities[0]?.findings).toEqual(expect.arrayContaining([expect.objectContaining({ rule: "no_explicit_relation_between_consecutive_blocks", severity: "warning" })]));
  });
});
