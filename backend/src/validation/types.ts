/**
 * Contrato del motor de validacion.
 *
 * Cada regla es una funcion independiente que recibe la propuesta ya resuelta
 * contra el estado vigente (via *_head, nunca via proposal.payload de otras
 * propuestas) y devuelve una lista de violaciones. Un registro central las
 * ejecuta todas y agrega el resultado en proposal.validation_report.
 *
 * - `error`   bloquea el paso a revision humana y el merge.
 * - `warning` no bloquea, pero se muestra al revisor.
 */
import type { Kysely } from "kysely";
import type { Database, ProposalKind } from "../db/schema.js";

export type Severity = "error" | "warning";

export interface Violation {
  /** Codigo estable de la regla, para que el cliente pueda reaccionar. */
  rule: string;
  severity: Severity;
  message: string;
  /** Contexto util para el autor o el revisor (slugs implicados, ids, ciclo...). */
  context?: Record<string, unknown>;
}

export interface ValidationReport {
  /** Cuando se ejecuto, para que el revisor sepa si el informe esta rancio. */
  checkedAt: string;
  /** Reglas que llegaron a ejecutarse, en orden. */
  rulesRun: string[];
  violations: Violation[];
  errorCount: number;
  warningCount: number;
  /** false si hay al menos un error: la propuesta no puede avanzar. */
  ok: boolean;
}

/**
 * Contexto que recibe una regla. Lleva el ejecutor de base de datos para que la
 * regla pueda consultar el estado vigente, y funciona igual dentro de una
 * transaccion (el merge revalida dentro de la suya).
 */
export interface RuleContext {
  db: Kysely<Database>;
  proposal: {
    id: string;
    kind: ProposalKind;
    authorId: string;
    targetConceptId: string | null;
    targetRelationId: string | null;
    targetPathId?: string | null;
    payload: unknown;
  };
}

export interface Rule {
  /** Codigo estable; aparece en `rulesRun` y en cada violacion que emite. */
  name: string;
  /** Tipos de propuesta a los que aplica. */
  appliesTo: readonly ProposalKind[];
  /** Que comprueba, en una linea. Se expone en la documentacion de la API. */
  description: string;
  run(context: RuleContext): Promise<Violation[]>;
}

export function emptyReport(): ValidationReport {
  return {
    checkedAt: new Date().toISOString(),
    rulesRun: [],
    violations: [],
    errorCount: 0,
    warningCount: 0,
    ok: true,
  };
}
