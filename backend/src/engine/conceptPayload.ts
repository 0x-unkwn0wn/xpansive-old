/**
 * Forma del payload de las propuestas de concepto, y su parseo.
 *
 * El payload es la ENTRADA de la propuesta: el diff que pide el autor. Se guarda
 * en proposal.payload para auditoria y para poder generar la version al
 * fusionar, pero nunca se lee como estado vigente.
 *
 * Se parsea dos veces a proposito:
 *  - al crear o actualizar la propuesta, para responder 400 cuanto antes;
 *  - al fusionar, porque una fila de la base pudo escribirse con otra version
 *    del codigo y el merge no debe confiar en que siga teniendo la forma buena.
 */
import { BadRequestError } from "../lib/errors.js";
import {
  asObject,
  optionalString,
  optionalStringArray,
  rejectUnknownKeys,
  requireEnum,
  requireSlug,
  requireString,
  requireUuid,
} from "../lib/parse.js";
import type { SourceType } from "../db/schema.js";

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

export interface CreateConceptPayload {
  domain: string;
  slug: string;
  name: string;
  kind: string;
  aliases: string[];
  summary: string;
  body: string | undefined;
  evidence: EvidenceInput[];
}

export interface EditConceptPayload {
  /** Solo los campos presentes se cambian; el resto se arrastra de la version vigente. */
  name: string | undefined;
  kind: string | undefined;
  aliases: string[] | undefined;
  summary: string | undefined;
  body: string | undefined;
  /** Evidencia a ANADIR. La de la version vigente se arrastra siempre. */
  evidence: EvidenceInput[];
}

export interface DeprecateConceptPayload {
  reason: string;
}

function parseEvidence(raw: unknown): EvidenceInput[] {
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

export function parseCreateConceptPayload(raw: unknown): CreateConceptPayload {
  const payload = asObject(raw, "payload");
  rejectUnknownKeys(
    payload,
    ["domain", "slug", "name", "kind", "aliases", "summary", "body", "evidence"],
    "payload",
  );

  return {
    domain: requireString(payload, "domain", { max: 40 }),
    slug: requireSlug(payload, "slug"),
    name: requireString(payload, "name", { max: 200 }),
    kind: requireString(payload, "kind", { max: 60 }),
    aliases: optionalStringArray(payload, "aliases", { maxLength: 200 }) ?? [],
    summary: requireString(payload, "summary", { max: 2000 }),
    body: optionalString(payload, "body", { max: 100_000 }),
    evidence: parseEvidence(payload["evidence"]),
  };
}

export function parseEditConceptPayload(raw: unknown): EditConceptPayload {
  const payload = asObject(raw, "payload");

  // El slug es la identidad publica del concepto y es fijo de por vida: si se
  // pudiera editar, las URLs ya publicadas dejarian de resolver.
  if ("slug" in payload) {
    throw new BadRequestError(
      "El slug de un concepto no se puede cambiar: es su identidad publica y es " +
        "estable entre versiones.",
    );
  }
  if ("domain" in payload) {
    throw new BadRequestError("Un concepto no puede cambiar de dominio.");
  }

  rejectUnknownKeys(
    payload,
    ["name", "kind", "aliases", "summary", "body", "evidence"],
    "payload",
  );

  const parsed: EditConceptPayload = {
    name: optionalString(payload, "name", { max: 200 }),
    kind: optionalString(payload, "kind", { max: 60 }),
    aliases: optionalStringArray(payload, "aliases", { maxLength: 200 }),
    summary: optionalString(payload, "summary", { max: 2000 }),
    body: optionalString(payload, "body", { max: 100_000 }),
    evidence: parseEvidence(payload["evidence"]),
  };

  const changesSomething =
    parsed.name !== undefined ||
    parsed.kind !== undefined ||
    parsed.aliases !== undefined ||
    parsed.summary !== undefined ||
    parsed.body !== undefined ||
    parsed.evidence.length > 0;

  if (!changesSomething) {
    throw new BadRequestError(
      "Una propuesta de edicion debe cambiar algo: incluye al menos uno de " +
        "name, kind, aliases, summary, body o evidence.",
    );
  }

  return parsed;
}

export function parseDeprecateConceptPayload(raw: unknown): DeprecateConceptPayload {
  const payload = asObject(raw, "payload");
  rejectUnknownKeys(payload, ["reason"], "payload");
  return {
    reason: requireString(payload, "reason", { min: 10, max: 2000 }),
  };
}
