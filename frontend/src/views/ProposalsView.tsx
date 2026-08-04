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

interface Props {
  /**
   * La lista se ve con o sin sesion — es la prueba de que nada entro sin
   * revisarse. Lo que cambia es el texto que invita a abrir una propuesta, que
   * sin cuenta no lleva a ninguna parte.
   */
  canEdit: boolean;
}

const FILTERS: Array<{ value: ProposalStatus | "todas"; label: string }> = [
  { value: "todas", label: "Todas" },
  { value: "open", label: "Abiertas" },
  { value: "changes_requested", label: "Con cambios pedidos" },
  { value: "approved", label: "Aprobadas" },
  { value: "merged", label: "Fusionadas" },
  { value: "rejected", label: "Rechazadas" },
];

export function ProposalsView({ canEdit }: Props) {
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
      <h1>Propuestas</h1>
      <p className="overview-lede">
        Todo cambio en el grafo empieza aqui. Nada se publica sin que otra persona
        lo revise.
      </p>

      <div className="filters" role="group" aria-label="Filtrar por estado">
        {FILTERS.map((option) => (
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
        <ErrorNotice title="No se pudieron cargar las propuestas" cause={error} />
      )}

      {proposals === null && error === null && <p className="loading">Cargando…</p>}

      {proposals !== null && proposals.length === 0 && (
        <p className="empty">
          No hay propuestas con ese filtro.
          {canEdit && " Abre una desde el articulo de un concepto o creando uno nuevo."}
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
                    <span className="proposal-target">{describeTarget(proposal)}</span>
                  </span>
                  <span className="proposal-signal">
                    {report === null ? (
                      <span className="empty">sin validar</span>
                    ) : report.errorCount > 0 ? (
                      <span className="signal-error">
                        {report.errorCount} error{report.errorCount > 1 ? "es" : ""}
                      </span>
                    ) : report.warningCount > 0 ? (
                      <span className="signal-warning">
                        {report.warningCount} aviso{report.warningCount > 1 ? "s" : ""}
                      </span>
                    ) : (
                      <span className="signal-ok">limpia</span>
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
