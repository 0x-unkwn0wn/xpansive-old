/**
 * El informe de validacion automatica.
 *
 * Es la pieza central de la interfaz de propuestas: es donde el motor explica
 * por que algo no puede avanzar. La distincion visual entre error y aviso no es
 * cosmetica, es la regla del sistema — un error bloquea la revision y el merge,
 * un aviso solo se le ensena al revisor — asi que se dice con todas las letras
 * en vez de dejarlo en un color.
 *
 * Algunas reglas devuelven contexto estructurado que vale mas que el mensaje: el
 * ciclo concreto que se cerraria, o la lista de aristas que hay que deprecar
 * primero. Se rinde aparte para que se pueda leer de un vistazo.
 */
import type { ValidationReport, Violation } from "../api/types.js";
import { hrefFor } from "../router.js";
import { normalizeReport } from "../validationReport.js";

interface Props {
  /** Tal como llega de la API; se normaliza aqui, no en quien llama. */
  report: ValidationReport | null;
  /**
   * Con dominio, las aristas que hay que deprecar primero se rinden como
   * enlaces a la accion. Sin el, como texto: el panel se usa tambien donde no
   * hay a donde ir.
   */
  domain?: string;
  /** Se muestra cuando aun no ha corrido ninguna validacion. */
  emptyLabel?: string;
}

function CycleTrail({ cycle }: { cycle: readonly string[] }) {
  return (
    <p className="violation-detail">
      {cycle.map((slug, index) => (
        <span key={`${slug}-${index}`}>
          <code>{slug}</code>
          {index < cycle.length - 1 && <span className="trail-arrow"> → </span>}
        </span>
      ))}
    </p>
  );
}

/**
 * Las aristas que bloquean una deprecacion.
 *
 * El motor no las lista para informar, las lista para que se pueda actuar: por
 * eso `concept_deprecate_has_no_relations` devuelve `context.relations`
 * estructurado y no solo el texto del mensaje. Decirle a alguien "depreca primero
 * estas aristas" y dejarle buscarlas a mano era quedarse a medias.
 */
function RelationList({
  relations,
  domain,
}: {
  relations: ReadonlyArray<Record<string, unknown>>;
  domain: string | undefined;
}) {
  return (
    <ul className="violation-list">
      {relations.map((relation, index) => {
        const triple = {
          sourceSlug: String(relation["sourceSlug"]),
          relationType: String(relation["relationType"]),
          targetSlug: String(relation["targetSlug"]),
        };
        const label = `${triple.sourceSlug} ${triple.relationType} ${triple.targetSlug}`;

        return (
          <li key={index}>
            {domain === undefined ? (
              <code>{label}</code>
            ) : (
              <a
                className="violation-action"
                href={hrefFor({
                  view: "propose-relation",
                  domain,
                  kind: "deprecate_relation",
                  triple,
                })}
              >
                <code>{label}</code>
                <span className="violation-action-verb">retirar →</span>
              </a>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ViolationDetail({
  violation,
  domain,
}: {
  violation: Violation;
  domain: string | undefined;
}) {
  const context = violation.context ?? {};

  const cycle = context["cycle"];
  if (Array.isArray(cycle)) return <CycleTrail cycle={cycle as string[]} />;

  const relations = context["relations"];
  if (Array.isArray(relations)) {
    return (
      <RelationList
        relations={relations as Array<Record<string, unknown>>}
        domain={domain}
      />
    );
  }

  const available = context["available"];
  if (Array.isArray(available)) {
    return (
      <p className="violation-detail">
        Validos: {(available as string[]).map((code) => <code key={code}>{code}</code>)}
      </p>
    );
  }

  return null;
}

export function ValidationReportPanel({ report, domain, emptyLabel }: Props) {
  const normalized = normalizeReport(report);

  if (normalized === null) {
    return (
      <p className="empty">{emptyLabel ?? "Todavia no se ha validado."}</p>
    );
  }

  const errors = normalized.violations.filter((v) => v.severity === "error");
  const warnings = normalized.violations.filter((v) => v.severity === "warning");

  return (
    <div className="report">
      <p className={`report-verdict ${normalized.ok ? "is-ok" : "is-blocked"}`}>
        {normalized.ok
          ? warnings.length === 0
            ? "Sin problemas. La propuesta puede revisarse."
            : `Puede revisarse, con ${warnings.length} aviso(s) para el revisor.`
          : `${errors.length} error(es) bloquean la revision y el merge.`}
      </p>

      {normalized.violations.length > 0 && (
        <ul className="violations">
          {[...errors, ...warnings].map((violation, index) => (
            <li className={`violation is-${violation.severity}`} key={index}>
              <div className="violation-head">
                <span className={`state state-${violation.severity === "error" ? "deprecated" : "superseded"}`}>
                  {violation.severity === "error" ? "bloquea" : "aviso"}
                </span>
                <code className="violation-rule">{violation.rule}</code>
              </div>
              <p className="violation-message">{violation.message}</p>
              <ViolationDetail violation={violation} domain={domain} />
            </li>
          ))}
        </ul>
      )}

      <p className="report-meta">
        {normalized.rulesRun.length} reglas ejecutadas ·{" "}
        {new Date(normalized.checkedAt).toLocaleString("es-ES")}
      </p>
    </div>
  );
}
