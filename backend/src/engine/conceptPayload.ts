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

export function parseCreateConceptPayload(raw: unknown): CreateConceptPayload {
  const payload = asObject(raw, "payload");

  // Se rechaza con mensaje propio en vez de dejarlo caer en "clave desconocida":
  // mandar `domain` no es una errata, es traer el modelo anterior, y quien lo
  // haga necesita leer por que ya no existe.
  if ("domain" in payload) {
    throw new BadRequestError(
      "Un concepto no se crea dentro de un dominio: el catalogo es unico y el slug " +
        "es identidad global. Los dominios agrupan rutas, y una ruta usa conceptos.",
    );
  }

  rejectUnknownKeys(
    payload,
    ["slug", "name", "kind", "aliases", "summary", "body", "evidence"],
    "payload",
  );

  return {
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
    ["name", "kind", "aliases", "summary", "body", "evidence"],
    "payload",
  );

  const parsed: EditConceptPayload = {
    name: optionalString(payload, "name", { max: 200 }),
    kind: optionalString(payload, "kind", { max: 60 }),
    aliases: optionalStringArray(payload, "aliases", { maxLength: 200 }),
    summary: optionalString(payload, "summary", { max: 2000 }),
    body: optionalString(payload, "body", { max: 100_000 }),
    evidence: parseEvidenceList(payload["evidence"]),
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
