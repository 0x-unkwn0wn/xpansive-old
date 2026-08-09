/**
 * Lista de propuestas.
 *
 * El estado de una propuesta y el veredicto de su validacion son dos cosas
 * distintas y se muestran por separado: `open` significa "viva y esperando
 * revision", pero que pueda avanzar depende del informe. Juntarlas en una sola
 * etiqueta escondería justo lo que el revisor necesita saber antes de abrirla.
 */
import { useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import type { Proposal, ProposalStatus } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { normalizeReport } from "../validationReport.js";
import { hrefFor } from "../router.js";
import { KIND_LABEL, STATUS_LABEL, describeTarget } from "../proposalLabels.js";
import { useI18n } from "../i18n.js";

interface Props {
  /**
   * La lista se ve con o sin sesion — es la prueba de que nada entro sin
   * revisarse. Lo que cambia es el texto que invita a abrir una propuesta, que
   * sin cuenta no lleva a ninguna parte.
   */
  canEdit: boolean;
}

export function ProposalsView({ canEdit }: Props) {
  const { locale } = useI18n();
  const c = locale === "en" ? {
    title: "Proposals", lede: "Every change to the graph starts here. Nothing is published until another person reviews it.", filterLabel: "Filter by status",
    filters: ["All", "Open", "Changes requested", "Approved", "Merged", "Rejected"], error: "Proposals could not be loaded", loading: "Loading…",
    empty: "There are no proposals matching this filter.", emptyAction: " Open one from a concept page or by creating a new concept.", unvalidated: "not validated",
    clean: "clean", errorWord: "error", errorsWord: "errors", warning: "warning", warnings: "warnings",
  } : {
    title: "Propuestas", lede: "Todo cambio en el grafo empieza aquí. Nada se publica sin que otra persona lo revise.", filterLabel: "Filtrar por estado",
    filters: ["Todas", "Abiertas", "Con cambios pedidos", "Aprobadas", "Fusionadas", "Rechazadas"], error: "No se pudieron cargar las propuestas", loading: "Cargando…",
    empty: "No hay propuestas con ese filtro.", emptyAction: " Abre una desde el artículo de un concepto o creando uno nuevo.", unvalidated: "sin validar",
    clean: "limpia", errorWord: "error", errorsWord: "errores", warning: "aviso", warnings: "avisos",
  };
  const filters: Array<{ value: ProposalStatus | "todas"; label: string }> = ["todas", "open", "changes_requested", "approved", "merged", "rejected"].map((value, index) => ({ value: value as ProposalStatus | "todas", label: c.filters[index]! }));
  const [proposals, setProposals] = useState<Proposal[] | null>(null);
  const [filter, setFilter] = useState<ProposalStatus | "todas">("todas");
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let cancelled = false;
    setProposals(null);
    setError(null);

    api
      .proposals(filter === "todas" ? {} : { status: filter })
      .then((result) => {
        if (!cancelled) setProposals(result.items);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(asApiError(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [filter]);

  return (
    <div className="overview">
      <h1>{c.title}</h1>
      <p className="overview-lede">
        {c.lede}
      </p>

      <div className="filters" role="group" aria-label={c.filterLabel}>
        {filters.map((option) => (
          <button
            key={option.value}
            type="button"
            className="filter"
            aria-pressed={filter === option.value}
            onClick={() => setFilter(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>

      {error !== null && (
        <ErrorNotice title={c.error} cause={error} />
      )}

      {proposals === null && error === null && <p className="loading">{c.loading}</p>}

      {proposals !== null && proposals.length === 0 && (
        <p className="empty">
          {c.empty}
          {canEdit && c.emptyAction}
        </p>
      )}

      {proposals !== null && proposals.length > 0 && (
        <ul className="proposal-list">
          {proposals.map((proposal) => {
            // Normalizado, no crudo: un informe a medias no puede acabar
            // etiquetado como "limpia", que es lo contrario de lo que pasa.
            const report = normalizeReport(proposal.validationReport);
            return (
              <li key={proposal.id}>
                <a
                  className="proposal-row"
                  href={hrefFor({ view: "proposal", id: proposal.id })}
                >
                  <span className={`state state-badge-${proposal.status}`}>
                    {STATUS_LABEL[proposal.status]}
                  </span>
                  <span className="proposal-what">
                    <span className="proposal-kind">{KIND_LABEL[proposal.kind]}</span>
                    {proposal.kind === "edit_concept" && (
                      // El idioma de CONTENIDO de la propuesta, no el de la
                      // interfaz de quien la esta listando: cada propuesta de
                      // edicion es de un idioma y solo uno.
                      <span className="locale-badge">{proposal.contentLocale === "en" ? "EN" : "ES"}</span>
                    )}
                    <span className="proposal-target">{describeTarget(proposal)}</span>
                  </span>
                  <span className="proposal-signal">
                    {report === null ? (
                      <span className="empty">{c.unvalidated}</span>
                    ) : report.errorCount > 0 ? (
                      <span className="signal-error">
                        {report.errorCount} {report.errorCount > 1 ? c.errorsWord : c.errorWord}
                      </span>
                    ) : report.warningCount > 0 ? (
                      <span className="signal-warning">
                        {report.warningCount} {report.warningCount > 1 ? c.warnings : c.warning}
                      </span>
                    ) : (
                      <span className="signal-ok">{c.clean}</span>
                    )}
                  </span>
                  <span className="proposal-author">{proposal.author.username}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
