/**
 * Detalle de una propuesta: que pide, que dice el motor y que puede hacer quien
 * la mira.
 *
 * Los permisos NO se calculan aqui. El servidor devuelve canReview, canMerge y
 * canEditPayload ya resueltos para el usuario de la sesion, y la interfaz se
 * limita a obedecerlos. Replicar las reglas en el cliente seria la forma segura
 * de que acabaran discrepando.
 *
 * Sin sesion la propuesta se lee entera — que pide, que dijo el motor, quien la
 * reviso — y no aparece ninguna accion. Ver como se decide un cambio es parte de
 * lo que esta plataforma afirma sobre si misma.
 *
 * Cuando una accion no esta disponible se dice POR QUE, en vez de esconder el
 * boton: que un contributor no pueda aprobar, o que nadie pueda aprobar su
 * propia propuesta, son reglas del modelo y merecen explicarse.
 */
import { useCallback, useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import type { MergeOutcome, Proposal, ReviewDecision, User } from "../api/types.js";
import { ValidationReportPanel } from "../components/ValidationReportPanel.js";
import { ProposalDiff } from "../components/ProposalDiff.js";
import { hrefFor, navigate } from "../router.js";
import { KIND_LABEL, STATUS_LABEL, describeTarget } from "../proposalLabels.js";

interface Props {
  id: string;
  actingUser: User | null;
}

const DECISION_LABEL: Record<ReviewDecision, string> = {
  approve: "Aprobar",
  request_changes: "Pedir cambios",
  reject: "Rechazar",
};

export function ProposalView({ id, actingUser }: Props) {
  const [proposal, setProposal] = useState<Proposal | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<ApiError | null>(null);
  const [merged, setMerged] = useState<MergeOutcome | null>(null);

  const load = useCallback(() => {
    api
      .proposal(id)
      .then(setProposal)
      .catch((cause: unknown) => {
        setError(asApiError(cause));
      });
  }, [id]);

  useEffect(() => {
    setProposal(null);
    setError(null);
    setMerged(null);
    setActionError(null);
    load();
  }, [load, actingUser?.id]);

  async function run(action: () => Promise<void>): Promise<void> {
    setBusy(true);
    setActionError(null);
    try {
      await action();
    } catch (cause: unknown) {
      // Nada se relanza: dentro de un async no lo recogeria ningun boundary y
      // acabaria como una promesa rechazada en la consola, con el usuario
      // mirando un boton que no hizo nada.
      setActionError(asApiError(cause));
    } finally {
      setBusy(false);
    }
  }

  const review = (decision: ReviewDecision) =>
    run(async () => {
      const updated = await api.review(id, decision, comment);
      setProposal(updated);
      setComment("");
    });

  const merge = () =>
    run(async () => {
      const result = await api.merge(id);
      setProposal(result.proposal);
      setMerged(result.merged);
    });

  const revalidate = () =>
    run(async () => {
      const result = await api.revalidate(id);
      setProposal(result.proposal);
    });

  const rebase = () => run(async () => { setProposal(await api.rebase(id)); });

  if (error !== null) {
    return <ErrorNotice title="No se pudo abrir la propuesta" cause={error} />;
  }

  if (proposal === null) return <p className="loading">Cargando…</p>;

  const isAuthor = actingUser !== null && actingUser.id === proposal.author.id;
  const isTerminal = proposal.status === "merged" || proposal.status === "rejected";
  const blocked = (proposal.validationReport?.errorCount ?? 0) > 0;

  return (
    <div className="article proposal-detail">
      <div className="article-meta">
        <a className="article-slug" href={hrefFor({ view: "proposals" })}>
          ← propuestas
        </a>
        <span className={`state state-badge-${proposal.status}`}>
          {STATUS_LABEL[proposal.status]}
        </span>
      </div>

      <h1 className="article-title">{KIND_LABEL[proposal.kind]}</h1>
      <p className="article-aliases">
        <span>{describeTarget(proposal)}</span>
        <span>por {proposal.author.username}</span>
        <span>{new Date(proposal.createdAt).toLocaleString("es-ES")}</span>
      </p>

      {merged !== null && (
        <div className="notice">
          <h2>Fusionada</h2>
          <p>
            {merged.label} quedó en la versión {merged.versionNum} ({merged.status}),
            evento #{merged.eventSeq}.{" "}
            {merged.concept !== undefined && (
              <a
                href={hrefFor({ view: "article", slug: merged.concept.slug })}
              >
                Ver el concepto
              </a>
            )}
          </p>
        </div>
      )}

      {proposal.versionState.isStale && (
        <div className="notice is-error" role="alert">
          <h2>Propuesta obsoleta</h2>
          <p>Se preparó sobre la versión {proposal.versionState.baseVersionNum ?? "—"}, pero la vigente es la {proposal.versionState.currentVersionNum ?? "—"}. No se puede aprobar ni fusionar hasta actualizar su base.</p>
          {proposal.canRebase && <button className="button" type="button" disabled={busy} onClick={rebase}>Reaplicar sobre la versión vigente</button>}
        </div>
      )}

      <ProposalDiff proposal={proposal} />

      <section className="section">
        <h2 className="section-heading">Validación automática</h2>
        <ValidationReportPanel report={proposal.validationReport} />
        {/*
          El informe se lee sin cuenta; volver a calcularlo, no. Reescribe el
          informe guardado, asi que es una escritura y el backend la rechaza sin
          sesion: ensenar el boton solo llevaria a un 401.
        */}
        {!isTerminal && actingUser !== null && (
          <button
            type="button"
            className="button is-quiet"
            onClick={revalidate}
            disabled={busy}
          >
            Volver a validar
          </button>
        )}
      </section>

      <details className="section payload-details"><summary>Ver payload técnico</summary><pre className="payload">{JSON.stringify(proposal.payload, null, 2)}</pre></details>

      <section className="section">
        <h2 className="section-heading">
          Revisión {proposal.reviews.length > 0 && `· ${proposal.reviews.length}`}
        </h2>

        {proposal.reviews.length === 0 ? (
          <p className="empty">Nadie la ha revisado todavía.</p>
        ) : (
          <ul className="reviews">
            {proposal.reviews.map((entry) => (
              <li key={entry.id}>
                <span className="review-who">{entry.reviewer.username}</span>
                <span className={`state state-decision-${entry.decision}`}>
                  {DECISION_LABEL[entry.decision].toLowerCase()}
                </span>
                {entry.comment !== null && (
                  <span className="review-comment">{entry.comment}</span>
                )}
              </li>
            ))}
          </ul>
        )}

        {actionError !== null && (
          // No es un ErrorNotice por lo mismo que en ProposeView: si lo que
          // fallo fue la revalidacion del merge, el informe dice mas que el
          // mensaje y se rinde entero debajo.
          <div className="notice is-error" role="alert" style={{ margin: "1.25rem 0" }}>
            <h2>No se pudo completar</h2>
            <p>{actionError.message}</p>
            {actionError.report !== null && (
              <div style={{ marginTop: "1rem" }}>
                <ValidationReportPanel report={actionError.report} />
              </div>
            )}
          </div>
        )}

        {!isTerminal && <ReviewActions
          proposal={proposal}
          actingUser={actingUser}
          isAuthor={isAuthor}
          blocked={blocked}
          busy={busy}
          comment={comment}
          onComment={setComment}
          onReview={review}
          onMerge={merge}
        />}

        {proposal.canEditPayload && (
          <p className="action-note">
            Eres el autor:{" "}
            <a
              href={hrefFor({ view: "proposals" })}
              onClick={(event) => {
                event.preventDefault();
                navigate({ view: "proposals" });
              }}
            >
              puedes corregir el payload
            </a>{" "}
            desde la API mientras siga abierta.
          </p>
        )}
      </section>
    </div>
  );
}

interface ActionProps {
  proposal: Proposal;
  actingUser: User | null;
  isAuthor: boolean;
  blocked: boolean;
  busy: boolean;
  comment: string;
  onComment: (value: string) => void;
  onReview: (decision: ReviewDecision) => void;
  onMerge: () => void;
}

/**
 * Los botones y, cuando no se puede, el motivo. Decir "no puedes aprobar tu
 * propia propuesta" ensena la regla; esconder el boton solo deja al usuario
 * preguntandose donde esta.
 */
function ReviewActions({
  proposal,
  actingUser,
  isAuthor,
  blocked,
  busy,
  comment,
  onComment,
  onReview,
  onMerge,
}: ActionProps) {
  if (actingUser === null) {
    return (
      <p className="action-note">
        Estás viendo la propuesta en solo lectura. Revisar y fusionar exige entrar
        con una cuenta con rol de revisión.
      </p>
    );
  }

  if (isAuthor) {
    return (
      <p className="action-note">
        Es tu propuesta. La revisión la hace otra persona.
      </p>
    );
  }

  // `canReview` del servidor mezcla dos cosas: que el rol lo permita y que el
  // informe deje avanzar. Aqui se separan, porque el motivo por el que no puedes
  // aprobar cambia por completo lo que tienes que hacer al respecto.
  const roleAllows = actingUser.role === "reviewer" || actingUser.role === "admin";

  if (!roleAllows) {
    return (
      <p className="action-note">
        Tu rol ({actingUser.role}) no permite revisar. Hace falta «revisa» o
        «admin».
      </p>
    );
  }

  return (
    <div className="actions">
      <label className="field">
        <span className="field-label">Comentario (opcional)</span>
        <textarea
          rows={2}
          value={comment}
          onChange={(event) => onComment(event.target.value)}
          placeholder="Qué has mirado o qué hay que corregir"
        />
      </label>

      <div className="action-row">
        <button
          type="button"
          className="button is-primary"
          disabled={busy || !proposal.canReview || blocked}
          onClick={() => onReview("approve")}
          title={blocked ? "La validación automática encontró errores" : undefined}
        >
          Aprobar
        </button>
        <button
          type="button"
          className="button"
          disabled={busy || blocked}
          onClick={() => onReview("request_changes")}
        >
          Pedir cambios
        </button>
        <button
          type="button"
          className="button is-danger"
          disabled={busy}
          onClick={() => onReview("reject")}
        >
          Rechazar
        </button>
        <div className="action-spacer" />
        <button
          type="button"
          className="button is-merge"
          disabled={busy || !proposal.canMerge}
          onClick={onMerge}
          title={
            proposal.status !== "approved"
              ? "Solo se fusionan propuestas aprobadas"
              : undefined
          }
        >
          Fusionar
        </button>
      </div>

      {blocked ? (
        <p className="action-note">
          La validación automática encontró errores, así que la propuesta no puede
          aprobarse. Rechazarla sí se puede: no tiene sentido obligar a nadie a
          arreglar algo que se va a descartar.
        </p>
      ) : proposal.status !== "approved" ? (
        <p className="action-note">
          Fusionar se habilita cuando la propuesta está aprobada.
        </p>
      ) : null}
    </div>
  );
}
