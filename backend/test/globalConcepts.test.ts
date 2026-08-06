/**
 * Conceptos globales (migracion 0014).
 *
 * Sustituye a `crossDomainRelations.test.ts`, que probaba la frontera anterior:
 * una arista podia cruzar de un dominio a otro si usaba vocabulario del motor, y
 * cada dominio llevaba su propio log. Aquella frontera desaparece aqui, porque
 * desaparece lo que la definia — la pertenencia de un concepto a un dominio.
 *
 * Lo que se comprueba es lo que el refactor promete:
 *
 *  1. El mismo concepto se usa en rutas de dominios distintos, sin copias.
 *  2. Lo que cambia entre rutas es el USO (rol, orden, contexto, obligatoriedad),
 *     nunca el concepto.
 *  3. Editar el concepto cambia lo que ven todas las rutas; editar un uso no
 *     toca el concepto.
 *  4. El slug es identidad global y no admite homonimos.
 *  5. Borrar una ruta o un dominio no se lleva por delante conocimiento.
 */
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, db } from "../src/db/client.js";
import { getConceptDetail, listConcepts } from "../src/engine/concepts.js";
import {
  getLearningPathBySlug,
  replaceLearningPathBlocks,
} from "../src/engine/learningPaths.js";
import { mergeProposal } from "../src/engine/merge.js";
import { createProposal } from "../src/engine/proposals.js";
import { submitReview } from "../src/engine/reviews.js";
import type { ValidationReport } from "../src/validation/types.js";
import {
  publishConcept,
  publishRoute,
  setupFixtures,
  type Fixtures,
} from "./helpers/fixtures.js";

let fx: Fixtures;
let tcpId: string;
let ipId: string;

beforeEach(async () => {
  fx = await setupFixtures();
  // Dos conceptos y ni una palabra sobre a que area pertenecen: es justo lo que
  // ya no se puede decir.
  ({ conceptId: tcpId } = await publishConcept(fx, { slug: "tcp", name: "TCP" }));
  ({ conceptId: ipId } = await publishConcept(fx, { slug: "ip", name: "IP" }));
});

afterAll(async () => {
  await closeDb();
});

function violations(report: ValidationReport | null, rule: string): number {
  return (report?.violations ?? []).filter((v) => v.rule === rule).length;
}

/**
 * Monta el caso que da nombre al refactor: dos rutas de dominios distintos
 * estudiando TCP con encuadres opuestos.
 */
async function twoRoutesSharingTcp(): Promise<void> {
  await publishRoute(fx, {
    domainId: fx.domainId,
    slug: "fundamentos-de-redes",
    title: "Fundamentos de redes",
    blocks: [
      {
        title: "La conexion fiable",
        concepts: [
          {
            conceptId: tcpId,
            role: "primary",
            context: "Comprender como se establece una conexion fiable.",
          },
          { conceptId: ipId, role: "support" },
        ],
      },
    ],
  });

  await publishRoute(fx, {
    domainId: fx.otherDomainId,
    slug: "analisis-de-trafico",
    title: "Analisis de trafico",
    blocks: [
      {
        title: "Sesiones anomalas",
        concepts: [
          {
            conceptId: tcpId,
            role: "support",
            context: "Identificar SYN scans, resets y sesiones anomalas.",
            required: false,
          },
        ],
      },
    ],
  });
}

describe("un concepto se usa en rutas de dominios distintos", () => {
  it("es el mismo registro en las dos: no se crea una copia", async () => {
    await twoRoutesSharingTcp();

    const fundamentos = await getLearningPathBySlug(db, "fundamentos-de-redes");
    const trafico = await getLearningPathBySlug(db, "analisis-de-trafico");

    const enFundamentos = fundamentos.blocks[0]!.concepts.find(
      (c) => c.concept.slug === "tcp",
    );
    const enTrafico = trafico.blocks[0]!.concepts.find((c) => c.concept.slug === "tcp");

    expect(enFundamentos?.concept.id).toBe(tcpId);
    expect(enTrafico?.concept.id).toBe(tcpId);

    // Y no hay un segundo "tcp" escondido en ningun sitio.
    const conceptos = await db
      .selectFrom("concept")
      .select("id")
      .where("slug", "=", "tcp")
      .execute();
    expect(conceptos).toHaveLength(1);
  });

  it("la ficha dice en que rutas se usa, que es de donde sale ahora su area", async () => {
    await twoRoutesSharingTcp();

    const tcp = await getConceptDetail(db, "tcp");
    expect(tcp.usedIn).toHaveLength(2);
    expect(tcp.usedIn.map((use) => use.domain.code).sort()).toEqual(["otro", "test"]);
    expect(tcp.usedIn.map((use) => use.route.slug).sort()).toEqual([
      "analisis-de-trafico",
      "fundamentos-de-redes",
    ]);
  });

  it("el contexto, el rol y la obligatoriedad son de la ruta, no del concepto", async () => {
    await twoRoutesSharingTcp();

    const tcp = await getConceptDetail(db, "tcp");
    const fundamentos = tcp.usedIn.find((u) => u.route.slug === "fundamentos-de-redes")!;
    const trafico = tcp.usedIn.find((u) => u.route.slug === "analisis-de-trafico")!;

    expect(fundamentos.role).toBe("primary");
    expect(fundamentos.required).toBe(true);
    expect(fundamentos.context).toContain("conexion fiable");

    expect(trafico.role).toBe("support");
    expect(trafico.required).toBe(false);
    expect(trafico.context).toContain("SYN scans");
  });

  it("cambiar el contexto de una ruta no toca el concepto ni la otra ruta", async () => {
    await twoRoutesSharingTcp();
    const antes = await getConceptDetail(db, "tcp");

    const trafico = await getLearningPathBySlug(db, "analisis-de-trafico");
    await replaceLearningPathBlocks(db, trafico.id, [
      {
        position: 1,
        title: "Sesiones anomalas",
        intro: "",
        concepts: [
          {
            conceptId: tcpId,
            role: "primary",
            context: "Otro encuadre completamente distinto.",
            required: true,
          },
        ],
      },
    ]);

    const despues = await getConceptDetail(db, "tcp");
    // El contenido global no se movio: mismo nombre, mismo resumen, misma version.
    expect(despues.name).toBe(antes.name);
    expect(despues.summary).toBe(antes.summary);
    expect(despues.versionNum).toBe(antes.versionNum);

    // Y la otra ruta conserva el suyo.
    const fundamentos = despues.usedIn.find(
      (u) => u.route.slug === "fundamentos-de-redes",
    )!;
    expect(fundamentos.context).toContain("conexion fiable");
  });

  it("editar el concepto cambia lo que ven todas las rutas a la vez", async () => {
    await twoRoutesSharingTcp();

    const proposal = await createProposal(fx.users.author, {
      kind: "edit_concept",
      targetSlug: "tcp",
      payload: { name: "TCP (Transmission Control Protocol)" },
    });
    await submitReview(proposal.id, fx.users.reviewer, {
      decision: "approve",
      comment: undefined,
    });
    await mergeProposal(proposal.id, fx.users.reviewer);

    for (const slug of ["fundamentos-de-redes", "analisis-de-trafico"]) {
      const route = await getLearningPathBySlug(db, slug);
      const tcp = route.blocks
        .flatMap((block) => block.concepts)
        .find((c) => c.concept.slug === "tcp");
      expect(tcp?.concept.name).toBe("TCP (Transmission Control Protocol)");
    }
  });

  it("el orden dentro del bloque lo decide cada ruta", async () => {
    const route = await publishRoute(fx, {
      domainId: fx.domainId,
      slug: "orden",
      blocks: [{ title: "Bloque", concepts: [{ conceptId: ipId }, { conceptId: tcpId }] }],
    });

    const detail = await getLearningPathBySlug(db, "orden");
    expect(detail.blocks[0]!.concepts.map((c) => c.concept.slug)).toEqual(["ip", "tcp"]);

    await replaceLearningPathBlocks(db, route.routeId, [
      {
        position: 1,
        title: "Bloque",
        intro: "",
        concepts: [
          { conceptId: tcpId, role: "primary", context: "", required: true },
          { conceptId: ipId, role: "support", context: "", required: true },
        ],
      },
    ]);

    const reordenado = await getLearningPathBySlug(db, "orden");
    expect(reordenado.blocks[0]!.concepts.map((c) => c.concept.slug)).toEqual([
      "tcp",
      "ip",
    ]);
  });
});

describe("el slug es identidad global", () => {
  it("la regla bloquea un segundo concepto con el mismo slug", async () => {
    // Antes de la 0014 esto era legitimo: bastaba con declararlo en otro
    // dominio, y el principio 1 quedaba en manos de la disciplina editorial.
    const proposal = await createProposal(fx.users.author, {
      kind: "create_concept",
      payload: {
        slug: "tcp",
        name: "TCP visto por seguridad",
        kind: "widget",
        summary: "Un segundo TCP, que es exactamente lo que no debe existir.",
      },
    });

    expect(violations(proposal.validationReport, "concept_slug_available")).toBe(1);
    expect(proposal.validationReport?.errorCount).toBeGreaterThan(0);
  });

  it("el indice lo impide tambien si alguien escribe saltandose el motor", async () => {
    await expect(
      db.insertInto("concept").values({ slug: "tcp" }).execute(),
    ).rejects.toThrow();
  });

  it("el payload de un concepto ya no acepta 'domain', y lo explica", async () => {
    await expect(
      createProposal(fx.users.author, {
        kind: "create_concept",
        payload: {
          domain: fx.domainCode,
          slug: "nuevo",
          name: "Nuevo",
          kind: "widget",
          summary: "Resumen suficientemente largo para pasar el parseo.",
        },
      }),
    ).rejects.toThrow(/espacio de conocimiento|no se crea dentro de un dominio/i);
  });
});

describe("el catalogo es unico, y el dominio solo una lente", () => {
  it("listConcepts los devuelve todos sin filtrar por dominio", async () => {
    const { items } = await listConcepts(db, { limit: 50, offset: 0 });
    expect(items.map((c) => c.slug).sort()).toEqual(["ip", "tcp"]);
  });

  it("usedByDomain acota a los que estudia ese dominio, sin ocultarlos del catalogo", async () => {
    await twoRoutesSharingTcp();

    const otro = await listConcepts(db, {
      limit: 50,
      offset: 0,
      usedByDomain: fx.otherDomainCode,
    });
    // "otro" solo estudia TCP; IP sigue existiendo, pero no en sus rutas.
    expect(otro.items.map((c) => c.slug)).toEqual(["tcp"]);

    const todos = await listConcepts(db, { limit: 50, offset: 0 });
    expect(todos.items).toHaveLength(2);
  });

  it("un concepto usado por dos rutas del mismo dominio aparece una sola vez", async () => {
    await publishRoute(fx, {
      domainId: fx.domainId,
      slug: "ruta-a",
      blocks: [{ title: "A", concepts: [{ conceptId: tcpId }] }],
    });
    await publishRoute(fx, {
      domainId: fx.domainId,
      slug: "ruta-b",
      blocks: [{ title: "B", concepts: [{ conceptId: tcpId }] }],
    });

    const { items, total } = await listConcepts(db, {
      limit: 50,
      offset: 0,
      usedByDomain: fx.domainCode,
    });
    expect(items).toHaveLength(1);
    expect(Number(total)).toBe(1);
  });
});

describe("borrar contenedores no borra conocimiento", () => {
  it("borrar una ruta se lleva sus bloques, no sus conceptos", async () => {
    await twoRoutesSharingTcp();
    const route = await getLearningPathBySlug(db, "analisis-de-trafico");

    await db.deleteFrom("learning_path").where("id", "=", route.id).execute();

    const tcp = await getConceptDetail(db, "tcp");
    expect(tcp.id).toBe(tcpId);
    expect(tcp.usedIn.map((use) => use.route.slug)).toEqual(["fundamentos-de-redes"]);
  });

  it("borrar un dominio se lleva sus rutas, no sus conceptos", async () => {
    await twoRoutesSharingTcp();

    await db.deleteFrom("domain").where("id", "=", fx.otherDomainId).execute();

    const tcp = await getConceptDetail(db, "tcp");
    expect(tcp.id).toBe(tcpId);
    expect(tcp.usedIn.map((use) => use.domain.code)).toEqual(["test"]);
  });
});
