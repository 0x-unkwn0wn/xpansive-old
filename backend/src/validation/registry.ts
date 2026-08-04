/**
 * Registro central de reglas de validacion.
 *
 * Ejecuta todas las reglas que aplican al tipo de propuesta y agrega sus
 * violaciones en un unico informe. Las reglas se ejecutan en secuencia y de
 * forma independiente: si una lanza, se convierte en un error de validacion
 * atribuido a esa regla en vez de tumbar el informe entero, para que un bug en
 * una regla nueva no bloquee todo el flujo.
 */
import type { Kysely } from "kysely";
import type { Database, ProposalKind } from "../db/schema.js";
import { conceptRules } from "./rules/concept.js";
import { relationRules } from "./rules/relation.js";
import { relationCoreRules } from "./rules/relationCore.js";
import { pathRules } from "./rules/path.js";
import type { Rule, RuleContext, ValidationReport, Violation } from "./types.js";

/**
 * Reglas activas, en el orden en que se ejecutan.
 *
 * Primero las de resolubilidad (que exista lo que se referencia), despues las
 * seis core de la seccion 5, que razonan sobre el grafo ya resuelto. El orden
 * importa para leer el informe: si un extremo no existe, el autor ve ese error
 * arriba y no una cascada de reglas de grafo que no pudieron comprobarse.
 */
export const rules: readonly Rule[] = [
  ...conceptRules,
  ...relationRules,
  ...relationCoreRules,
  ...pathRules,
];

export function rulesFor(kind: ProposalKind): readonly Rule[] {
  return rules.filter((rule) => rule.appliesTo.includes(kind));
}

export async function runRules(
  db: Kysely<Database>,
  proposal: RuleContext["proposal"],
): Promise<ValidationReport> {
  const applicable = rulesFor(proposal.kind);
  const violations: Violation[] = [];
  const rulesRun: string[] = [];

  for (const rule of applicable) {
    rulesRun.push(rule.name);
    try {
      violations.push(...(await rule.run({ db, proposal })));
    } catch (error) {
      violations.push({
        rule: rule.name,
        severity: "error",
        message:
          `La regla "${rule.name}" no pudo comprobarse: ` +
          (error instanceof Error ? error.message : String(error)),
        context: { ruleFailed: true },
      });
    }
  }

  const errorCount = violations.filter((v) => v.severity === "error").length;
  const warningCount = violations.length - errorCount;

  return {
    checkedAt: new Date().toISOString(),
    rulesRun,
    violations,
    errorCount,
    warningCount,
    ok: errorCount === 0,
  };
}

/** Catalogo de reglas, para exponerlo en la API y documentar el motor. */
export function describeRules(): Array<{
  name: string;
  description: string;
  appliesTo: readonly ProposalKind[];
}> {
  return rules.map((rule) => ({
    name: rule.name,
    description: rule.description,
    appliesTo: rule.appliesTo,
  }));
}
