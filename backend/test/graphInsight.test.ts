/**
 * El analisis del grafo contra la base de datos real y contra HTTP.
 *
 * `graphTraversal` y `graphMetrics` prueban los algoritmos sobre snapshots
 * escritos a mano. Lo que se prueba AQUI es lo otro, que es donde estan los fallos
 * que un snapshot sintetico no puede tener:
 *
 *  1. Que el snapshot se construya bien desde las tablas: solo estado vigente,
 *     solo aristas publicadas, la semantica de los tipos leida de su fila.
 *  2. Que la CACHE por revision no sirva un grafo viejo despues de un merge.
 *  3. Que los endpoints validen la entrada y respondan los codigos del contrato.
 */
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/api/app.js";
import { closeDb, db } from "../src/db/client.js";
import { buildConceptInsight, buildRouteInsight } from "../src/graph/insight.js";
import { loadGraphSnapshot, resetSnapshotCache } from "../src/graph/snapshot.js";
import { foundationIds, orientedLinks } from "../src/graph/traversal.js";
import { listRelationTypes } from "../src/engine/relations.js";
import {
  publishConcept,
  publishRelation,
  publishRoute,
  setupFixtures,
  type Fixtures,
} from "./helpers/fixtures.js";

let fx: Fixtures;
let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

beforeEach(async () => {
  fx = await setupFixtures();
  /*
   * La cache es por REVISION del grafo, y la revision incluye
   * `max(graph_event.event_seq)`. Los fixtures truncan con RESTART IDENTITY, asi
   * que dos tests seguidos pueden producir la misma revision con grafos distintos:
   * sin este reset, el segundo leeria el grafo del primero. En produccion no puede
   * pasar —la secuencia no vuelve atras— pero aqui si, y callarlo dejaria un test
   * que falla segun el orden en que corra.
   */
  resetSnapshotCache();
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await closeDb();
});

/**
 * Los tipos de los fixtures son genericos del motor (`depends_on`, `relates_to`) y
 * NO traen semantica: la migracion solo rellena el vocabulario que ya existia. Se
 * declara aqui la de los tres que usan estos tests, que es exactamente lo que hara
 * quien anada un tipo nuevo.
 */
async function declareSemantics(): Promise<void> {
  await db
    .updateTable("relation_type")
    .set({
      semantic_group: "dependency",
      semantic_direction: "forward",
      traversal_weight: 1,
      in_dependencies: true,
      in_learning: true,
      display_priority: 10,
    })
    .where("code", "=", "depends_on")
    .execute();
  await db
    .updateTable("relation_type")
    .set({
      semantic_group: "dependency",
      semantic_direction: "backward",
      traversal_weight: 1,
      in_dependencies: true,
      in_learning: true,
      display_priority: 15,
    })
    .where("code", "=", "is_dependency_of")
    .execute();
  await db
    .updateTable("relation_type")
    .set({
      semantic_group: "comparison",
      semantic_direction: "peer",
      traversal_weight: 0.3,
      in_similarity: true,
      display_priority: 60,
    })
    .where("code", "=", "relates_to")
    .execute();
}

/** kernel <- proceso <- contenedor, mas una comparacion suelta. */
async function seedStack(): Promise<void> {
  await declareSemantics();
  await publishConcept(fx, { slug: "kernel", name: "Kernel" });
  await publishConcept(fx, { slug: "proceso", name: "Proceso" });
  await publishConcept(fx, { slug: "contenedor", name: "Contenedor" });
  await publishConcept(fx, { slug: "maquina-virtual", name: "Maquina virtual" });
  await publishRelation(fx, { sourceSlug: "proceso", targetSlug: "kernel" });
  await publishRelation(fx, { sourceSlug: "contenedor", targetSlug: "proceso" });
  await publishRelation(fx, {
    sourceSlug: "contenedor",
    targetSlug: "maquina-virtual",
    typeCode: "relates_to",
  });
  resetSnapshotCache();
}

describe("construccion del snapshot", () => {
  it("lee la semantica de la fila del tipo, no de una tabla en el codigo", async () => {
    await declareSemantics();
    const types = new Map((await listRelationTypes(db)).map((type) => [type.code, type]));
    expect(types.get("depends_on")).toMatchObject({
      group: "dependency",
      direction: "forward",
      inDependencies: true,
      inLearning: true,
      weight: 1,
    });
    // Un tipo sin declarar no participa en nada: es el defecto prudente de la 0028.
    expect(types.get("builds_on")).toMatchObject({
      group: "other",
      direction: "neutral",
      inDependencies: false,
      inLearning: false,
    });
  });

  it("solo carga aristas publicadas", async () => {
    await seedStack();
    await publishRelation(fx, {
      sourceSlug: "maquina-virtual",
      targetSlug: "kernel",
      status: "deprecated",
    });
    resetSnapshotCache();

    const snapshot = await loadGraphSnapshot(db);
    const down = orientedLinks(snapshot, "maquina-virtual", "dependencies", "down");
    expect(down).toEqual([]);
  });

  it("orienta bien un tipo backward sembrado en la base", async () => {
    await declareSemantics();
    await publishConcept(fx, { slug: "kernel" });
    await publishConcept(fx, { slug: "docker" });
    // "kernel is_dependency_of docker": backward, asi que el kernel esta DEBAJO.
    await publishRelation(fx, {
      sourceSlug: "kernel",
      targetSlug: "docker",
      typeCode: "is_dependency_of",
    });
    resetSnapshotCache();

    const snapshot = await loadGraphSnapshot(db);
    const kernelId = snapshot.conceptBySlug.get("kernel")!.id;
    const dockerId = snapshot.conceptBySlug.get("docker")!.id;
    expect(orientedLinks(snapshot, dockerId, "dependencies", "down").map((l) => l.conceptId)).toEqual([
      kernelId,
    ]);
    expect([...foundationIds(snapshot)]).toEqual([kernelId]);
  });

  it("cachea por revision y se renueva cuando el grafo cambia", async () => {
    await seedStack();
    const first = await loadGraphSnapshot(db);
    expect(await loadGraphSnapshot(db)).toBe(first);

    // Publicar una arista mueve event_seq, asi que la revision ya no coincide.
    await publishRelation(fx, { sourceSlug: "maquina-virtual", targetSlug: "kernel" });
    const second = await loadGraphSnapshot(db);
    expect(second).not.toBe(first);
    expect(second.revision).not.toBe(first.revision);
    expect(second.edges.length).toBe(first.edges.length + 1);
  });

  it("se renueva tambien cuando cambia una ruta, que no pasa por el log de eventos", async () => {
    await seedStack();
    const first = await loadGraphSnapshot(db);
    const kernelId = first.conceptBySlug.get("kernel")!.id;
    await publishRoute(fx, {
      domainId: fx.domainId,
      slug: "fundamentos",
      blocks: [{ title: "Bloque", concepts: [{ conceptId: kernelId }] }],
    });

    const second = await loadGraphSnapshot(db);
    expect(second.revision).not.toBe(first.revision);
    expect(second.usageByConcept.get(kernelId)).toHaveLength(1);
  });
});

describe("aparicion en rutas", () => {
  it("cuenta rutas y bloques de las áreas que lo estudian, sin duplicar", async () => {
    await seedStack();
    const snapshot = await loadGraphSnapshot(db);
    const kernelId = snapshot.conceptBySlug.get("kernel")!.id;
    const procesoId = snapshot.conceptBySlug.get("proceso")!.id;

    await publishRoute(fx, {
      domainId: fx.domainId,
      slug: "linux",
      title: "Linux por dentro",
      blocks: [
        { title: "Uno", concepts: [{ conceptId: kernelId }] },
        { title: "Dos", concepts: [{ conceptId: kernelId }, { conceptId: procesoId }] },
      ],
    });
    await publishRoute(fx, {
      domainId: fx.otherDomainId,
      slug: "seguridad",
      title: "Seguridad del sistema",
      blocks: [{ title: "Uno", concepts: [{ conceptId: kernelId }] }],
    });

    const insight = buildConceptInsight(await loadGraphSnapshot(db), "kernel")!;
    // Dos rutas, tres bloques, dos áreas: el mismo concepto en las dos, sin copias.
    expect(insight.placement.routeCount).toBe(2);
    expect(insight.placement.blockCount).toBe(3);
    expect(insight.placement.domains.map((domain) => domain.code).sort()).toEqual(
      [fx.domainCode, fx.otherDomainCode].sort(),
    );
    expect(insight.placement.primaryDomain?.code).toBe(fx.domainCode);
    expect(insight.structure.domainSpread).toBe(2);
  });

  it("una ruta en borrador cuenta como ubicacion pero no como publicada", async () => {
    await seedStack();
    const snapshot = await loadGraphSnapshot(db);
    const kernelId = snapshot.conceptBySlug.get("kernel")!.id;
    await publishRoute(fx, {
      domainId: fx.domainId,
      slug: "borrador",
      status: "draft",
      blocks: [{ title: "Uno", concepts: [{ conceptId: kernelId }] }],
    });

    const insight = buildConceptInsight(await loadGraphSnapshot(db), "kernel")!;
    expect(insight.placement.routeCount).toBe(1);
    expect(insight.placement.publishedRouteCount).toBe(0);
  });

  it("el analisis de una ruta sale de la version VIGENTE, no de las superadas", async () => {
    await seedStack();
    const snapshot = await loadGraphSnapshot(db);
    const kernelId = snapshot.conceptBySlug.get("kernel")!.id;
    const procesoId = snapshot.conceptBySlug.get("proceso")!.id;
    await publishRoute(fx, {
      domainId: fx.domainId,
      slug: "una-ruta",
      blocks: [{ title: "Uno", concepts: [{ conceptId: procesoId }] }],
    });

    const insight = buildRouteInsight(await loadGraphSnapshot(db), "una-ruta")!;
    expect(insight.coverage.concepts).toBe(1);
    // proceso depende del kernel y la ruta no lo abre: es lo que da por sabido.
    expect(insight.missingPrerequisites.map((item) => item.concept.id)).toEqual([kernelId]);
    expect(insight.nextConcepts.map((item) => item.concept.slug)).toEqual(["contenedor"]);
  });
});

interface HttpResult {
  status: number;
  body: Record<string, unknown>;
}

async function get(path: string): Promise<HttpResult> {
  const response = await fetch(`${baseUrl}/api${path}`);
  const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
  return { status: response.status, body };
}

describe("endpoints", () => {
  it("GET /concepts/:slug/insight responde el analisis y es publico", async () => {
    await seedStack();
    const { status, body } = await get("/concepts/contenedor/insight");
    expect(status).toBe(200);
    expect(body).toMatchObject({ concept: { slug: "contenedor" } });
    expect(body["revision"]).toBeTypeOf("string");
    const prerequisites = body["prerequisites"] as { items: Array<{ concept: { slug: string } }> };
    expect(prerequisites.items.map((item) => item.concept.slug)).toContain("proceso");
  });

  it("GET /concepts/:slug/insight da 404 si el concepto no existe", async () => {
    await seedStack();
    expect((await get("/concepts/no-existe/insight")).status).toBe(404);
  });

  it("rechaza una profundidad fuera de rango en vez de recortarla en silencio", async () => {
    await seedStack();
    const { status, body } = await get("/concepts/contenedor/insight?maxDepth=99");
    expect(status).toBe(400);
    expect(body).toMatchObject({ error: { code: "bad_request" } });
  });

  it("rechaza una perspectiva desconocida", async () => {
    await seedStack();
    expect((await get("/concepts/contenedor/insight?perspective=magia")).status).toBe(400);
  });

  it("GET /graph/paths marca el resultado como derivado y no como ruta", async () => {
    await seedStack();
    const { status, body } = await get("/graph/paths?from=kernel&to=contenedor");
    expect(status).toBe(200);
    expect(body["origin"]).toBe("derived");
    const items = body["items"] as Array<{ concepts: Array<{ slug: string }> }>;
    expect(items[0]!.concepts.map((concept) => concept.slug)).toEqual([
      "kernel",
      "proceso",
      "contenedor",
    ]);
  });

  it("GET /graph/paths valida los slugs y el destino", async () => {
    await seedStack();
    expect((await get("/graph/paths?from=KERNEL&to=contenedor")).status).toBe(400);
    expect((await get("/graph/paths?to=contenedor")).status).toBe(400);
    expect((await get("/graph/paths?from=kernel&to=no-existe")).status).toBe(404);
  });

  it("GET /graph/metrics responde los agregados del grafo", async () => {
    await seedStack();
    const { status, body } = await get("/graph/metrics?limit=3");
    expect(status).toBe(200);
    expect(body["totals"]).toMatchObject({ concepts: 4 });
    expect((body["foundations"] as unknown[]).length).toBeGreaterThan(0);
  });

  it("GET /routes/:slug/insight distingue 'sin bloques' de 'no existe'", async () => {
    await seedStack();
    await db
      .insertInto("learning_path")
      .values({ domain_id: fx.domainId, slug: "vacia" })
      .execute();

    expect((await get("/routes/no-existe/insight")).status).toBe(404);
    const empty = await get("/routes/vacia/insight");
    expect(empty.status).toBe(200);
  });
});
