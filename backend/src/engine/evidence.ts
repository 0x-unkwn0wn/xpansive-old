/**
 * Evidencia: fuentes que respaldan una version concreta.
 *
 * Compartido por conceptos y relaciones. La tabla `evidence` ata cada fila a
 * EXACTAMENTE una version (su CHECK lo obliga), asi que hay dos consecuencias
 * que este fichero centraliza:
 *
 *  - al crear una version nueva hay que ARRASTRAR la evidencia de la anterior,
 *    o cada edicion perderia las fuentes;
 *  - las fuentes nuevas se materializan AL FUSIONAR, no al proponer, para que
 *    una propuesta rechazada no deje filas sueltas.
 */
import type { Transaction } from "kysely";
import type { Database, SourceType } from "../db/schema.js";
import { BadRequestError } from "../lib/errors.js";
import {
  asObject,
  optionalString,
  rejectUnknownKeys,
  requireEnum,
  requireString,
  requireUuid,
} from "../lib/parse.js";

const SOURCE_TYPES = [
  "rfc",
  "book",
  "official_doc",
  "paper",
  "course",
  "other",
] as const satisfies readonly SourceType[];

/** Referencia a una fuente ya existente, o una fuente nueva a crear al fusionar. */
export type EvidenceInput =
  | { kind: "existing"; sourceId: string; note: string | undefined }
  | {
      kind: "new";
      source: {
        title: string;
        url: string | undefined;
        citation: string | undefined;
        sourceType: SourceType;
      };
      note: string | undefined;
    };

export function parseEvidenceList(raw: unknown): EvidenceInput[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) {
    throw new BadRequestError('"evidence" debe ser una lista.');
  }
  if (raw.length > 20) {
    throw new BadRequestError('"evidence" no puede tener mas de 20 elementos.');
  }

  return raw.map((item, index) => {
    const entry = asObject(item, `evidence[${index}]`);
    rejectUnknownKeys(entry, ["sourceId", "source", "note"], `evidence[${index}]`);
    const note = optionalString(entry, "note", {
      max: 500,
      path: `evidence[${index}].note`,
    });

    const hasId = entry["sourceId"] !== undefined && entry["sourceId"] !== null;
    const hasInline = entry["source"] !== undefined && entry["source"] !== null;

    if (hasId === hasInline) {
      throw new BadRequestError(
        `"evidence[${index}]" debe llevar exactamente uno de "sourceId" (fuente existente) ` +
          `o "source" (fuente nueva).`,
      );
    }

    if (hasId) {
      return {
        kind: "existing" as const,
        sourceId: requireUuid(entry["sourceId"], `evidence[${index}].sourceId`),
        note,
      };
    }

    const source = asObject(entry["source"], `evidence[${index}].source`);
    rejectUnknownKeys(
      source,
      ["title", "url", "citation", "sourceType"],
      `evidence[${index}].source`,
    );
    const url = optionalString(source, "url", {
      max: 2000,
      path: `evidence[${index}].source.url`,
    });
    const citation = optionalString(source, "citation", {
      max: 1000,
      path: `evidence[${index}].source.citation`,
    });
    // Mismo CHECK que la tabla source: url o citation, al menos uno.
    if (url === undefined && citation === undefined) {
      throw new BadRequestError(
        `"evidence[${index}].source" necesita al menos "url" o "citation".`,
      );
    }

    return {
      kind: "new" as const,
      source: {
        title: requireString(source, "title", {
          max: 500,
          path: `evidence[${index}].source.title`,
        }),
        url,
        citation,
        sourceType: requireEnum(source, "sourceType", SOURCE_TYPES),
      },
      note,
    };
  });
}

/** A que clase de version se ata la evidencia. */
export type EvidenceTarget = "concept" | "relation";

function columnFor(target: EvidenceTarget): "concept_version_id" | "relation_version_id" {
  return target === "concept" ? "concept_version_id" : "relation_version_id";
}

function rowFor(
  target: EvidenceTarget,
  versionId: string,
): { concept_version_id: string | null; relation_version_id: string | null } {
  return target === "concept"
    ? { concept_version_id: versionId, relation_version_id: null }
    : { concept_version_id: null, relation_version_id: versionId };
}

/** Copia los vinculos de evidencia de una version a la siguiente. */
export async function carryForwardEvidence(
  trx: Transaction<Database>,
  target: EvidenceTarget,
  fromVersionId: string,
  toVersionId: string,
): Promise<void> {
  const column = columnFor(target);

  const inherited = await trx
    .selectFrom("evidence")
    .select(["source_id", "note"])
    .where(column, "=", fromVersionId)
    .execute();

  if (inherited.length === 0) return;

  await trx
    .insertInto("evidence")
    .values(
      inherited.map((row) => ({
        source_id: row.source_id,
        ...rowFor(target, toVersionId),
        note: row.note,
      })),
    )
    .execute();
}

/**
 * Crea las fuentes nuevas del payload y vincula todas como evidencia de la
 * version. Tolera que la version ya tenga evidencia arrastrada: no duplica.
 */
export async function attachEvidence(
  trx: Transaction<Database>,
  target: EvidenceTarget,
  versionId: string,
  evidence: readonly EvidenceInput[],
): Promise<void> {
  if (evidence.length === 0) return;

  // Se resuelve el id y su nota juntos: si se separaran, la nota de una fuente
  // creada en el propio payload no tendria como reencontrar su id.
  const resolved: Array<{ sourceId: string; note: string | null }> = [];

  for (const entry of evidence) {
    let sourceId: string;

    if (entry.kind === "existing") {
      sourceId = entry.sourceId;
    } else {
      // Reutiliza una fuente identica ya registrada en vez de duplicarla: dos
      // contribuidores citando la misma RFC no deberian crear dos filas.
      const existing = await trx
        .selectFrom("source")
        .select("id")
        .where("title", "=", entry.source.title)
        .where("source_type", "=", entry.source.sourceType)
        .executeTakeFirst();

      if (existing !== undefined) {
        sourceId = existing.id;
      } else {
        const created = await trx
          .insertInto("source")
          .values({
            title: entry.source.title,
            url: entry.source.url ?? null,
            citation: entry.source.citation ?? null,
            source_type: entry.source.sourceType,
          })
          .returning("id")
          .executeTakeFirstOrThrow();
        sourceId = created.id;
      }
    }

    // Dos entradas del mismo payload pueden acabar en la misma fuente (una por
    // id y otra citando el mismo titulo): se queda la primera.
    if (!resolved.some((r) => r.sourceId === sourceId)) {
      resolved.push({ sourceId, note: entry.note ?? null });
    }
  }

  const column = columnFor(target);
  const already = await trx
    .selectFrom("evidence")
    .select("source_id")
    .where(column, "=", versionId)
    .execute();
  const alreadyIds = new Set(already.map((row) => row.source_id));

  const fresh = resolved
    .filter((entry) => !alreadyIds.has(entry.sourceId))
    .map((entry) => ({
      source_id: entry.sourceId,
      ...rowFor(target, versionId),
      note: entry.note,
    }));

  if (fresh.length === 0) return;
  await trx.insertInto("evidence").values(fresh).execute();
}

/** Ids de fuente referenciados por id en un payload, para validarlos. */
export function referencedSourceIds(evidence: readonly EvidenceInput[]): string[] {
  return evidence
    .filter((e): e is Extract<EvidenceInput, { kind: "existing" }> => e.kind === "existing")
    .map((e) => e.sourceId);
}
