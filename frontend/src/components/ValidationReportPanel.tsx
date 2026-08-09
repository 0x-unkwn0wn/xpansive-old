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
import { useI18n, type Locale } from "../i18n.js";

interface Props {
  /** Tal como llega de la API; se normaliza aqui, no en quien llama. */
  report: ValidationReport | null;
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
  locale,
}: {
  relations: ReadonlyArray<Record<string, unknown>>;
  locale: Locale;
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

        // La accion se ofrece siempre. Antes dependia de tener un dominio a mano
        // para componer la URL, y el panel se usaba en sitios donde no lo habia;
        // el trio identifica la arista por si solo desde la 0014.
        return (
          <li key={index}>
            <a
              className="violation-action"
              href={hrefFor({
                view: "propose-relation",
                kind: "deprecate_relation",
                triple,
              })}
            >
              <code>{label}</code>
              <span className="violation-action-verb">{locale === "en" ? "withdraw" : "retirar"} →</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

function ViolationDetail({ violation, locale }: { violation: Violation; locale: Locale }) {
  const context = violation.context ?? {};

  const cycle = context["cycle"];
  if (Array.isArray(cycle)) return <CycleTrail cycle={cycle as string[]} />;

  const relations = context["relations"];
  if (Array.isArray(relations)) {
    return <RelationList relations={relations as Array<Record<string, unknown>>} locale={locale} />;
  }

  const available = context["available"];
  if (Array.isArray(available)) {
    return (
      <p className="violation-detail">
        {locale === "en" ? "Valid values" : "Válidos"}: {(available as string[]).map((code) => <code key={code}>{code}</code>)}
      </p>
    );
  }

  return null;
}

export function ValidationReportPanel({ report, emptyLabel }: Props) {
  const { locale } = useI18n(); const en = locale === "en";
  const normalized = normalizeReport(report);

  if (normalized === null) {
    return (
      <p className="empty">{emptyLabel ?? (en ? "It has not been validated yet." : "Todavía no se ha validado.")}</p>
    );
  }

  const errors = normalized.violations.filter((v) => v.severity === "error");
  const warnings = normalized.violations.filter((v) => v.severity === "warning");

  return (
    <div className="report">
      <p className={`report-verdict ${normalized.ok ? "is-ok" : "is-blocked"}`}>
        {normalized.ok
          ? warnings.length === 0
            ? (en ? "No issues found. The proposal is ready for review." : "Sin problemas. La propuesta puede revisarse.")
            : en ? `Ready for review, with ${warnings.length} warning(s).` : `Puede revisarse, con ${warnings.length} aviso(s) para el revisor.`
          : en ? `${errors.length} error(s) block review and merge.` : `${errors.length} error(es) bloquean la revisión y el merge.`}
      </p>

      {normalized.violations.length > 0 && (
        <ul className="violations">
          {[...errors, ...warnings].map((violation, index) => (
            <li className={`violation is-${violation.severity}`} key={index}>
              <div className="violation-head">
                <span className={`state state-${violation.severity === "error" ? "deprecated" : "superseded"}`}>
                  {violation.severity === "error" ? (en ? "blocks" : "bloquea") : (en ? "warning" : "aviso")}
                </span>
                <code className="violation-rule">{violation.rule}</code>
              </div>
              <p className="violation-message">{violation.message}</p>
              <ViolationDetail violation={violation} locale={locale} />
            </li>
          ))}
        </ul>
      )}

      <p className="report-meta">
        {normalized.rulesRun.length} {en ? "rules run" : "reglas ejecutadas"} ·{" "}
        {new Date(normalized.checkedAt).toLocaleString(en ? "en-GB" : "es-ES")}
      </p>
    </div>
  );
}
