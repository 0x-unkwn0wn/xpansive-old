/**
 * La normalizacion del informe de validacion.
 *
 * Nace de un bug real: el seed guardaba `{ violations: [], note: "..." }`, sin
 * `rulesRun` ni `checkedAt`. Abrir el detalle de una propuesta sembrada rompia
 * la interfaz al leer `rulesRun.length`, y —peor, porque no se notaba— la lista
 * las etiquetaba como **"limpia"**: dijo que estaba comprobado algo que nadie
 * comprobo.
 *
 * `validation_report` es jsonb, asi que la base no garantiza su forma y conviven
 * filas escritas por versiones distintas del codigo. Estos casos fijan la regla.
 */
import { describe, expect, it } from "vitest";
import type { ValidationReport } from "../src/api/types.js";
import { normalizeReport } from "../src/validationReport.js";

/** Lo que el seed guardaba antes, y lo que sigue habiendo en bases ya sembradas. */
const SEED_STUB = {
  violations: [],
  note: "Contenido de bootstrap: sembrado sin pasar por validacion automatica.",
};

const REAL: ValidationReport = {
  checkedAt: "2026-07-26T10:00:00.000Z",
  rulesRun: ["concept_slug_available", "concept_has_evidence"],
  violations: [
    { rule: "concept_slug_available", severity: "error", message: "Slug tomado." },
    { rule: "concept_has_evidence", severity: "warning", message: "Sin fuentes." },
  ],
  errorCount: 1,
  warningCount: 1,
  ok: false,
};

describe("normalizeReport", () => {
  it("trata el informe a medias del seed como ausencia de validacion", () => {
    // No es un informe incompleto: es que no hubo validacion. Decir "limpia" de
    // algo que nadie comprobo es peor que no decir nada.
    expect(normalizeReport(SEED_STUB)).toBeNull();
  });

  it("descarta lo que no pudo escribir el motor", () => {
    for (const raw of [
      null,
      undefined,
      "un texto",
      42,
      {},
      { rulesRun: [] }, // sin checkedAt
      { checkedAt: "2026-07-26T10:00:00.000Z" }, // sin rulesRun
      { checkedAt: 1234, rulesRun: [] }, // checkedAt que no es fecha
    ]) {
      expect(normalizeReport(raw)).toBeNull();
    }
  });

  it("deja intacto un informe del motor", () => {
    expect(normalizeReport(REAL)).toEqual(REAL);
  });

  it("acepta un informe legitimo que no encontro nada", () => {
    const limpio = {
      checkedAt: "2026-07-26T10:00:00.000Z",
      rulesRun: ["concept_slug_available"],
      violations: [],
      errorCount: 0,
      warningCount: 0,
      ok: true,
    };

    expect(normalizeReport(limpio)).toEqual(limpio);
  });

  it("recalcula los contadores en vez de creerselos", () => {
    // Los contadores deciden si algo puede avanzar. Derivarlos de las
    // violaciones hace imposible que digan lo contrario que la lista.
    const mentiroso = { ...REAL, errorCount: 0, warningCount: 0, ok: true };

    expect(normalizeReport(mentiroso)).toMatchObject({
      errorCount: 1,
      warningCount: 1,
      ok: false,
    });
  });

  it("sobrevive a un informe del motor sin la lista de violaciones", () => {
    const sinLista = { checkedAt: "2026-07-26T10:00:00.000Z", rulesRun: ["x"] };

    expect(normalizeReport(sinLista)).toMatchObject({
      violations: [],
      errorCount: 0,
      ok: true,
    });
  });
});
