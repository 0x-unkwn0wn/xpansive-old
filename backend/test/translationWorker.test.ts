/**
 * Tests del worker y de las CLIs contra la base de datos real.
 *
 * El proveedor SIEMPRE se simula: ningun test de este repositorio puede
 * depender de una llamada de red ni gastar tokens. Lo que se comprueba aqui es
 * lo que solo se ve con Postgres delante: que una correccion humana sobrevive,
 * que el hash del origen evita traducir dos veces, que una respuesta invalida no
 * pisa lo que habia, y que `--dry-run` no escribe.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "../src/db/client.js";
import { enqueueTranslation } from "../src/translation/jobs.js";
import { rememberTranslation } from "../src/translation/memory.js";
import type { TranslationProvider, TranslationRequest } from "../src/translation/prompt.js";
import { planRegeneration, regenerate } from "../src/translation/regenerate.js";
import { processOne } from "../src/translation/worker.js";
import { auditTranslations } from "../src/translation/audit.js";
import { publishConcept, setupFixtures, type Fixtures } from "./helpers/fixtures.js";

let fixtures: Fixtures;

beforeEach(async () => {
  fixtures = await setupFixtures();
});

/** Proveedor simulado. `EN:<texto>` por defecto; sustituible por clave. */
function fakeProvider(
  overrides: Record<string, string> = {},
  capture?: { requests: TranslationRequest[] },
): TranslationProvider {
  return {
    name: "fake",
    translate: vi.fn(async (request: TranslationRequest) => {
      capture?.requests.push(request);
      const fields: Record<string, string> = {};
      for (const field of request.fields) {
        fields[field.key] = overrides[field.key] ?? `EN ${field.text}`;
      }
      return { fields, model: "fake-1", usage: { inputTokens: 100, outputTokens: 40 } };
    }),
  };
}

function failingProvider(message = "el proveedor no responde"): TranslationProvider {
  return { name: "fake", translate: vi.fn().mockRejectedValue(new Error(message)) };
}

async function enqueue(versionId: string): Promise<void> {
  await db.transaction().execute((trx) => enqueueTranslation(trx, "concept", versionId));
}

/**
 * Siembra glosario para el test.
 *
 * Hace falta porque `translation_glossary.updated_by` referencia `app_user`, asi
 * que el TRUNCATE ... CASCADE de los fixtures se lleva por delante lo que
 * sembro la migracion 0038. En produccion esas filas persisten; aqui cada test
 * declara la terminologia que necesita, que ademas lo deja legible.
 */
async function seedGlossary(
  entries: readonly { source: string; target: string; kind?: "term" | "protected" }[],
): Promise<void> {
  await db
    .insertInto("translation_glossary")
    .values(
      entries.map((entry) => ({
        source_locale: "es",
        target_locale: "en",
        source_text: entry.source.toLocaleLowerCase("es"),
        target_text: entry.target,
        kind: entry.kind ?? "term",
      })),
    )
    .execute();
}

function readTranslation(versionId: string) {
  return db
    .selectFrom("concept_version_translation")
    .selectAll()
    .where("concept_version_id", "=", versionId)
    .where("locale", "=", "en")
    .executeTakeFirst();
}

// ---------------------------------------------------------------------------

describe("worker de traduccion", () => {
  it("traduce un concepto y lo publica con el proveedor y las metricas anotadas", async () => {
    const { versionId } = await publishConcept(fixtures, {
      slug: "http-3",
      name: "HTTP/3",
      summary: "Version de HTTP que viaja sobre QUIC.",
    });
    await enqueue(versionId);

    expect(
      await processOne(
        fakeProvider({ name: "HTTP/3", summary: "A version of HTTP that runs over QUIC." }),
      ),
    ).toBe(true);

    const translation = await readTranslation(versionId);
    expect(translation?.name).toBe("HTTP/3");
    expect(translation?.summary).toBe("A version of HTTP that runs over QUIC.");
    expect(translation?.status).toBe("published");
    expect(translation?.translated_by).toBe("fake");
    expect(translation?.quality_flags).toEqual([]);

    const job = await db
      .selectFrom("translation_job")
      .selectAll()
      .where("target_version_id", "=", versionId)
      .executeTakeFirstOrThrow();
    expect(job.status).toBe("completed");
    expect(job.provider).toBe("fake");
    expect(job.model).toBe("fake-1");
    expect(job.input_tokens).toBe(100);
    expect(job.output_tokens).toBe(40);
    expect(job.duration_ms).not.toBeNull();
  });

  it("le pasa al traductor el contexto del concepto, no solo el campo", async () => {
    await seedGlossary([
      { source: "paquete", target: "packet" },
      { source: "consulta", target: "query" },
      { source: "ip", target: "IP", kind: "protected" },
    ]);
    const { versionId } = await publishConcept(fixtures, {
      slug: "paquete",
      name: "Paquete",
      summary: "Unidad de datos IP que viaja por la red.",
    });
    await enqueue(versionId);

    const capture = { requests: [] as TranslationRequest[] };
    await processOne(fakeProvider({}, capture));

    const request = capture.requests[0]!;
    expect(request.context.entityType).toBe("concept");
    expect(request.context.entityName).toBe("Paquete");
    expect(request.context.conceptKind).toBe("abstract_concept");
    expect(request.glossary.map((term) => term.source)).toContain("paquete");
    expect(request.protectedTerms).toContain("IP");
    // "consulta" no aparece en el texto: no debe pagarse su coste.
    expect(request.glossary.map((term) => term.source)).not.toContain("consulta");
  });

  it("marca needs_review cuando la validacion encuentra algo roto", async () => {
    const { versionId } = await publishConcept(fixtures, {
      slug: "dns",
      name: "DNS",
      summary: "DNS traduce nombres de dominio en direcciones IP para los clientes.",
    });
    await enqueue(versionId);

    // Pierde el protocolo protegido y deja español dentro.
    await processOne(
      fakeProvider({ summary: "El sistema traduce names para los clientes que lo piden." }),
    );

    const translation = await readTranslation(versionId);
    expect(translation?.status).toBe("needs_review");
    expect(translation?.quality_flags.length).toBeGreaterThan(0);
  });

  it("no vuelve a traducir si el contenido no cambio", async () => {
    const { versionId } = await publishConcept(fixtures, { slug: "tcp", name: "TCP" });
    await enqueue(versionId);
    const provider = fakeProvider();
    await processOne(provider);
    expect(provider.translate).toHaveBeenCalledTimes(1);

    // Segundo job sobre la misma version, mismo contenido: cache por hash.
    await db
      .updateTable("translation_job")
      .set({ status: "pending", attempts: 0, available_at: new Date() })
      .where("target_version_id", "=", versionId)
      .execute();
    await processOne(provider);
    expect(provider.translate).toHaveBeenCalledTimes(1);
  });

  it("una respuesta invalida no sobrescribe la traduccion existente", async () => {
    const { versionId } = await publishConcept(fixtures, { slug: "udp", name: "UDP" });
    await enqueue(versionId);
    await processOne(fakeProvider({ name: "UDP" }));
    const before = await readTranslation(versionId);

    await db
      .updateTable("translation_job")
      .set({ status: "pending", attempts: 0, available_at: new Date() })
      .where("target_version_id", "=", versionId)
      .execute();
    // Cambia el original para que la cache no lo salte, y falla el proveedor.
    await db
      .updateTable("concept_version")
      .set({ summary: "Resumen nuevo." })
      .where("id", "=", versionId)
      .execute();
    await processOne(failingProvider());

    const after = await readTranslation(versionId);
    expect(after?.name).toBe(before?.name);
    expect(after?.updated_at).toEqual(before?.updated_at);

    const job = await db
      .selectFrom("translation_job")
      .selectAll()
      .where("target_version_id", "=", versionId)
      .executeTakeFirstOrThrow();
    // Reintentable, no perdido, y con el motivo guardado.
    expect(job.status).toBe("pending");
    expect(job.attempts).toBe(1);
    expect(job.available_at.valueOf()).toBeGreaterThan(Date.now());
    expect(job.last_error).toContain("no responde");
  });

  it("reutiliza la memoria y no pide al proveedor lo que ya tradujo una persona", async () => {
    await rememberTranslation(db, {
      sourceLocale: "es",
      targetLocale: "en",
      field: "name",
      sourceText: "Solicitud",
      targetText: "Request",
    });
    const { versionId } = await publishConcept(fixtures, {
      slug: "solicitud",
      name: "Solicitud",
      summary: "Mensaje que el cliente envia.",
    });
    await enqueue(versionId);

    const capture = { requests: [] as TranslationRequest[] };
    await processOne(fakeProvider({}, capture));

    expect((await readTranslation(versionId))?.name).toBe("Request");
    expect(capture.requests[0]!.fields.map((field) => field.key)).not.toContain("name");
  });
});

// ---------------------------------------------------------------------------

describe("precedencia de las correcciones humanas", () => {
  async function withManualName(): Promise<string> {
    const { versionId } = await publishConcept(fixtures, {
      slug: "peticion",
      name: "Peticion",
      summary: "Mensaje inicial.",
    });
    await db
      .insertInto("concept_version_translation")
      .values({
        concept_version_id: versionId,
        locale: "en",
        name: "Request",
        aliases: [],
        summary: "Initial message.",
        body: null,
        status: "manual",
        source_hash: "manual",
        translated_by: "revisor",
        manually_edited: true,
        manual_fields: ["name"],
      })
      .execute();
    return versionId;
  }

  it("el worker nunca reescribe un campo corregido a mano", async () => {
    const versionId = await withManualName();
    await enqueue(versionId);

    // El proveedor devolveria "Petition"; no debe llegar a la base.
    await processOne(fakeProvider({ name: "Petition" }));

    const translation = await readTranslation(versionId);
    expect(translation?.name).toBe("Request");
    expect(translation?.status).toBe("manual");
    expect(translation?.manual_fields).toEqual(["name"]);
  });

  it("pero si regenera los campos que nadie toco", async () => {
    const versionId = await withManualName();
    await enqueue(versionId);
    await processOne(fakeProvider({ summary: "The first message." }));

    const translation = await readTranslation(versionId);
    expect(translation?.name).toBe("Request");
    expect(translation?.summary).toBe("The first message.");
  });

  it("una traduccion `reviewed` tampoco se toca", async () => {
    const { versionId } = await publishConcept(fixtures, { slug: "ip", name: "IP" });
    await db
      .insertInto("concept_version_translation")
      .values({
        concept_version_id: versionId,
        locale: "en",
        name: "IP address",
        aliases: [],
        summary: null,
        body: null,
        status: "reviewed",
        source_hash: "reviewed",
        translated_by: "revisor",
        manually_edited: true,
        manual_fields: ["name", "summary", "body"],
      })
      .execute();
    await enqueue(versionId);
    await processOne(fakeProvider({ name: "IP" }));

    expect((await readTranslation(versionId))?.name).toBe("IP address");
  });

  it("`reviewed` protege la fila entera aunque no declare campos manuales", async () => {
    // Confirmar una traduccion generada no obliga a marcar campo por campo:
    // `reviewed` afirma que se reviso la fila. Sin esta guarda, un cambio del
    // original la regeneraria por tener `manual_fields` vacio.
    const { versionId } = await publishConcept(fixtures, {
      slug: "tls",
      name: "TLS",
      summary: "Protocolo de cifrado en transito.",
    });
    await db
      .insertInto("concept_version_translation")
      .values({
        concept_version_id: versionId, locale: "en", name: "TLS",
        aliases: [], summary: "Transport encryption protocol.", body: null,
        status: "reviewed", source_hash: "hash-viejo", translated_by: "revisor",
        manually_edited: true, manual_fields: [],
      })
      .execute();
    await enqueue(versionId);

    const provider = fakeProvider({ summary: "OTRA COSA" });
    await processOne(provider);

    expect(provider.translate).not.toHaveBeenCalled();
    expect((await readTranslation(versionId))?.summary).toBe("Transport encryption protocol.");
  });
});

// ---------------------------------------------------------------------------

describe("regeneracion masiva", () => {
  async function seedThree(): Promise<void> {
    const generated = await publishConcept(fixtures, { slug: "gen", name: "Generado" });
    const manual = await publishConcept(fixtures, { slug: "man", name: "Manual" });
    const reviewed = await publishConcept(fixtures, { slug: "rev", name: "Revisado" });

    await db
      .insertInto("concept_version_translation")
      .values([
        {
          concept_version_id: generated.versionId, locale: "en", name: "Generated",
          aliases: [], summary: null, body: null, status: "published",
          source_hash: "a", translated_by: "fake", manually_edited: false, manual_fields: [],
        },
        {
          concept_version_id: manual.versionId, locale: "en", name: "Manual",
          aliases: [], summary: null, body: null, status: "manual",
          source_hash: "b", translated_by: "revisor", manually_edited: true, manual_fields: ["name"],
        },
        {
          concept_version_id: reviewed.versionId, locale: "en", name: "Reviewed",
          aliases: [], summary: null, body: null, status: "reviewed",
          source_hash: "c", translated_by: "revisor", manually_edited: true, manual_fields: ["name"],
        },
      ])
      .execute();
  }

  const options = {
    locale: "en" as const,
    dryRun: false,
    includeNeedsReview: true,
    includeMissing: false,
    forceHuman: false,
    limit: undefined,
    space: undefined,
    domain: undefined,
    concept: undefined,
  };

  it("solo regenera lo generado automaticamente", async () => {
    await seedThree();
    const { summary, eligible } = await planRegeneration(options);

    expect(summary.found).toBe(3);
    expect(summary.eligible).toBe(1);
    expect(summary.skippedManual).toBe(1);
    expect(summary.skippedReviewed).toBe(1);
    expect(eligible.map((item) => item.label)).toEqual(["gen"]);
  });

  it("--dry-run no escribe nada en la base de datos", async () => {
    await seedThree();
    const before = await db
      .selectFrom("concept_version_translation")
      .select(["concept_version_id", "source_hash", "updated_at"])
      .orderBy("concept_version_id")
      .execute();
    const jobsBefore = await db
      .selectFrom("translation_job")
      .select((eb) => eb.fn.countAll<number>().as("total"))
      .executeTakeFirstOrThrow();

    const summary = await regenerate({ ...options, dryRun: true });
    expect(summary.wouldRegenerate).toBe(1);
    expect(summary.regenerated).toBe(0);

    expect(
      await db
        .selectFrom("concept_version_translation")
        .select(["concept_version_id", "source_hash", "updated_at"])
        .orderBy("concept_version_id")
        .execute(),
    ).toEqual(before);
    expect(
      (
        await db
          .selectFrom("translation_job")
          .select((eb) => eb.fn.countAll<number>().as("total"))
          .executeTakeFirstOrThrow()
      ).total,
    ).toEqual(jobsBefore.total);
  });

  it("encola solo lo elegible e invalida su cache por hash", async () => {
    await seedThree();
    await regenerate(options);

    const jobs = await db.selectFrom("translation_job").selectAll().execute();
    expect(jobs).toHaveLength(1);
    expect(jobs[0]!.status).toBe("pending");

    const hashes = await db
      .selectFrom("concept_version_translation")
      .select(["status", "source_hash"])
      .execute();
    // Solo la generada pierde el hash; las humanas conservan el suyo.
    expect(hashes.filter((row) => row.source_hash === "pending-regeneration")).toHaveLength(1);
    expect(hashes.find((row) => row.status === "manual")?.source_hash).toBe("b");
  });

  it("--limit permite regenerar por lotes", async () => {
    await publishConcept(fixtures, { slug: "uno", name: "Uno" });
    await publishConcept(fixtures, { slug: "dos", name: "Dos" });
    const rows = await db.selectFrom("concept_version").select("id").execute();
    await db
      .insertInto("concept_version_translation")
      .values(
        rows.map((row) => ({
          concept_version_id: row.id, locale: "en", name: "x",
          aliases: [], summary: null, body: null, status: "published" as const,
          source_hash: "z", translated_by: "fake", manually_edited: false, manual_fields: [],
        })),
      )
      .execute();

    expect((await planRegeneration({ ...options, limit: 1 })).summary.eligible).toBe(1);
  });

  it("--force-human es el unico camino para pisar una correccion humana", async () => {
    await seedThree();
    expect((await planRegeneration({ ...options, forceHuman: true })).summary.eligible).toBe(3);
  });

  it("--include-missing recoge lo que nunca se ha traducido", async () => {
    // El caso de despues de sembrar: contenido publicado y cero traducciones.
    // Sin este flag no habria forma de generar el ingles de un catalogo nuevo.
    await publishConcept(fixtures, { slug: "sin-traducir", name: "Sin traducir" });
    await seedThree();

    const sinFlag = await planRegeneration(options);
    expect(sinFlag.summary.found).toBe(3);
    expect(sinFlag.eligible.map((item) => item.label)).toEqual(["gen"]);

    const conFlag = await planRegeneration({ ...options, includeMissing: true });
    expect(conFlag.summary.missing).toBe(1);
    expect(conFlag.eligible.map((item) => item.label).sort()).toEqual(["gen", "sin-traducir"]);
  });

  it("encola tambien los huecos, y el worker los traduce", async () => {
    const { versionId } = await publishConcept(fixtures, {
      slug: "nuevo",
      name: "Concepto nuevo",
      summary: "Resumen en español.",
    });

    await regenerate({ ...options, includeMissing: true });
    expect(await processOne(fakeProvider({ name: "New concept" }))).toBe(true);

    const translation = await readTranslation(versionId);
    expect(translation?.name).toBe("New concept");
    expect(translation?.status).toBe("published");
  });
});

// ---------------------------------------------------------------------------

describe("auditoria", () => {
  it("encuentra traducciones sospechosas sin modificar nada", async () => {
    await seedGlossary([
      { source: "quic", target: "QUIC", kind: "protected" },
      { source: "udp", target: "UDP", kind: "protected" },
    ]);
    const { versionId } = await publishConcept(fixtures, {
      slug: "quic",
      name: "QUIC",
      summary: "QUIC transporta flujos multiplexados sobre UDP con cifrado obligatorio.",
    });
    await db
      .insertInto("concept_version_translation")
      .values({
        concept_version_id: versionId,
        locale: "en",
        name: "QUIC",
        // Pierde QUIC y UDP, y deja español: tres hallazgos comprobables.
        summary: "El protocolo transporta flows multiplexados con cifrado obligatorio.",
        aliases: [],
        body: null,
        status: "published",
        source_hash: "a",
        translated_by: "libretranslate",
        manually_edited: false,
        manual_fields: [],
      })
      .execute();

    const before = await readTranslation(versionId);
    const report = await auditTranslations({ locale: "en" });

    expect(report.scanned).toBe(1);
    expect(report.withErrors).toBe(1);
    expect(report.entries[0]?.slug).toBe("quic");
    expect(report.entries[0]?.findings.map((finding) => finding.code)).toContain(
      "protected_term_lost",
    );
    // No toca nada.
    expect(await readTranslation(versionId)).toEqual(before);
  });

  it("no denuncia una traduccion correcta", async () => {
    const { versionId } = await publishConcept(fixtures, {
      slug: "socket",
      name: "Socket",
      summary: "Punto final de una conexion TCP.",
    });
    await db
      .insertInto("concept_version_translation")
      .values({
        concept_version_id: versionId, locale: "en", name: "Socket",
        summary: "An endpoint of a TCP connection.", aliases: [], body: null,
        status: "published", source_hash: "a", translated_by: "fake",
        manually_edited: false, manual_fields: [],
      })
      .execute();

    const report = await auditTranslations({ locale: "en" });
    expect(report.clean).toBe(1);
    expect(report.entries).toHaveLength(0);
  });
});
