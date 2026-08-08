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
  requireSlug,
  requireString,
} from "../lib/parse.js";
import { parseEvidenceList, type EvidenceInput } from "./evidence.js";

export type { EvidenceInput };

export interface CreateConceptPayload {
  knowledgeSpace: string;
  slug: string;
  name: string;
  kind: string;
  aliases: string[];
  summary: string;
  body: string | undefined;
  evidence: EvidenceInput[];
}

export interface EditConceptPayload {
  /** Locale de contenido explicito. Nunca se deduce de Accept-Language. */
  locale: "es" | "en";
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

export function parseCreateConceptPayload(raw: unknown): CreateConceptPayload {
  const payload = asObject(raw, "payload");

  if ("domain" in payload) {
    throw new BadRequestError(
      "Un concepto pertenece a un espacio de conocimiento, no a un área. Usa knowledgeSpace.",
    );
  }

  rejectUnknownKeys(
    payload,
    ["knowledgeSpace", "slug", "name", "kind", "aliases", "summary", "body", "evidence"],
    "payload",
  );

  return {
    knowledgeSpace: optionalString(payload, "knowledgeSpace", { max: 80 }) ?? "computer-science",
    slug: requireSlug(payload, "slug"),
    name: requireString(payload, "name", { max: 200 }),
    kind: requireString(payload, "kind", { max: 60 }),
    aliases: optionalStringArray(payload, "aliases", { maxLength: 200 }) ?? [],
    summary: requireString(payload, "summary", { max: 2000 }),
    body: optionalString(payload, "body", { max: 100_000 }),
    evidence: parseEvidenceList(payload["evidence"]),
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
    throw new BadRequestError(
      "Un concepto no tiene dominio desde que el catalogo es unico: no hay nada que " +
        "cambiar. Si quieres que otra area lo estudie, anadelo a una ruta suya.",
    );
  }

  rejectUnknownKeys(
    payload,
    ["locale", "name", "kind", "aliases", "summary", "body", "evidence"],
    "payload",
  );

  const parsed: EditConceptPayload = {
    locale: payload["locale"] === "es" || payload["locale"] === "en"
      ? payload["locale"]
      : (() => { throw new BadRequestError('"payload.locale" debe ser "es" o "en".'); })(),
    name: optionalString(payload, "name", { max: 200 }),
    kind: optionalString(payload, "kind", { max: 60 }),
    aliases: optionalStringArray(payload, "aliases", { maxLength: 200 }),
    summary: optionalString(payload, "summary", { max: 2000 }),
    body: optionalString(payload, "body", { max: 100_000 }),
    evidence: parseEvidenceList(payload["evidence"]),
  };

  if (parsed.locale !== "es" && (parsed.kind !== undefined || parsed.evidence.length > 0)) {
    throw new BadRequestError(
      "Una traduccion solo puede cambiar campos linguisticos; kind y evidence pertenecen al contenido canonico.",
    );
  }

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
