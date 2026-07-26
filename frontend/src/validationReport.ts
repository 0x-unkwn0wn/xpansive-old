/**
 * Normaliza lo que venga en `validationReport` antes de rendirlo.
 *
 * `validation_report` es una columna `jsonb`: la base no garantiza su forma, y
 * en un grafo versionado conviven filas escritas por versiones distintas del
 * codigo. El contenido sembrado, sin ir mas lejos, guardaba un informe a medias.
 *
 * La regla es una sola: **un informe solo cuenta si lo produjo el motor**, y eso
 * se reconoce por `checkedAt` y `rulesRun` — cuando se ejecuto y que reglas
 * corrieron. Sin eso no es un informe incompleto, es que no hubo validacion, y
 * decir "limpia" de algo que nadie comprobo es peor que no decir nada.
 */
import type { ValidationReport, Violation } from "./api/types.js";

export function normalizeReport(raw: unknown): ValidationReport | null {
  if (typeof raw !== "object" || raw === null) return null;

  const report = raw as Partial<ValidationReport>;

  // Las dos senales de que esto lo escribio el motor de validacion.
  if (typeof report.checkedAt !== "string") return null;
  if (!Array.isArray(report.rulesRun)) return null;

  const violations: Violation[] = Array.isArray(report.violations)
    ? report.violations
    : [];

  // Los contadores se recalculan en vez de creerse: son lo que decide si algo
  // puede avanzar, y derivarlos de las violaciones no puede contradecirlas.
  const errorCount = violations.filter((v) => v.severity === "error").length;
  const warningCount = violations.filter((v) => v.severity === "warning").length;

  return {
    checkedAt: report.checkedAt,
    rulesRun: report.rulesRun,
    violations,
    errorCount,
    warningCount,
    ok: errorCount === 0,
  };
}
