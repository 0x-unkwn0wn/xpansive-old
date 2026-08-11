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
import { KIND_LABEL, KIND_LABEL_EN, STATUS_LABEL, STATUS_LABEL_EN, describeTarget } from "../proposalLabels.js";
import type { RelationStyleMap } from "../relationStyle.js";
import { useI18n } from "../i18n.js";

interface Props {
  id: string;
  actingUser: User | null;
  styles: RelationStyleMap;
}

const DECISION_LABEL: Record<ReviewDecision, string> = {
  approve: "Aprobar",
  request_changes: "Pedir cambios",
  reject: "Rechazar",
};
const DECISION_LABEL_EN: Record<ReviewDecision, string> = { approve: "Approved", request_changes: "Changes requested", reject: "Rejected" };

export function ProposalView({ id, actingUser, styles }: Props) {
  const { locale } = useI18n(); const en = locale === "en";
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
      setComment("");
      // Una corrección localizada no crea una versión canónica nueva: su único
      // efecto es actualizar la fila de traducción. Obligar al mismo reviewer a
      // pulsar después «Fusionar» hacía que «Aprobar» pareciese guardar, pero la
      // corrección quedaba solamente en estado approved. Se aplica en la misma
      // interacción después de que el servidor confirme permiso y validación.
      if (decision === "approve" && updated.kind === "edit_concept" && updated.contentLocale === "en" && updated.canMerge) {
        const result = await api.merge(id);
        setProposal(result.proposal);
        setMerged(result.merged);
      } else {
        setProposal(updated);
      }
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
    return <ErrorNotice title={en ? "Could not open the proposal" : "No se pudo abrir la propuesta"} cause={error} />;
  }

  if (proposal === null) return <p className="loading">{en ? "Loading…" : "Cargando…"}</p>;

  const isAuthor = actingUser !== null && actingUser.id === proposal.author.id;
  const isTerminal = proposal.status === "merged" || proposal.status === "rejected";
  const blocked = (proposal.validationReport?.errorCount ?? 0) > 0;

  return (
    <div className="article proposal-detail">
      <div className="article-meta">
        <a className="article-slug" href={hrefFor({ view: "proposals" })}>
          ← {en ? "proposals" : "propuestas"}
        </a>
        <span className={`state state-badge-${proposal.status}`}>
          {(en ? STATUS_LABEL_EN : STATUS_LABEL)[proposal.status]}
        </span>
        {proposal.kind === "edit_concept" && (
          // Que idioma de CONTENIDO toca esta propuesta, para que el revisor
          // no tenga que abrir el diff para saberlo.
          <span className="locale-badge" title={en ? "Content language" : "Idioma del contenido"}>
            {proposal.contentLocale === "en" ? "EN" : "ES"}
          </span>
        )}
      </div>

      <h1 className="article-title">{(en ? KIND_LABEL_EN : KIND_LABEL)[proposal.kind]}</h1>
      <p className="article-aliases">
        <span>{describeTarget(proposal, locale)}</span>
        <span>{en ? "by" : "por"} {proposal.author.username}</span>
        <span>{new Date(proposal.createdAt).toLocaleString(en ? "en-GB" : "es-ES")}</span>
      </p>

      {merged !== null && (
        <div className="notice">
          <h2>{en ? "Merged" : "Fusionada"}</h2>
          <p>
            {merged.label} quedó en la versión {merged.versionNum} ({merged.status}),
            evento #{merged.eventSeq}.{" "}
            {merged.concept !== undefined && (
              <a
                href={hrefFor({ view: "article", slug: merged.concept.slug })}
              >
                {en ? "View concept" : "Ver el concepto"}
              </a>
            )}
          </p>
        </div>
      )}

      {proposal.versionState.isStale && (
        <div className="notice is-error" role="alert">
          <h2>{en ? "Outdated proposal" : "Propuesta obsoleta"}</h2>
          <p>{en ? `Prepared against version ${proposal.versionState.baseVersionNum ?? "—"}, but the current version is ${proposal.versionState.currentVersionNum ?? "—"}. Update its base before approval or merge.` : `Se preparó sobre la versión ${proposal.versionState.baseVersionNum ?? "—"}, pero la vigente es la ${proposal.versionState.currentVersionNum ?? "—"}. No se puede aprobar ni fusionar hasta actualizar su base.`}</p>
          {proposal.canRebase && <button className="button" type="button" disabled={busy} onClick={rebase}>{en ? "Reapply to current version" : "Reaplicar sobre la versión vigente"}</button>}
        </div>
      )}

      <ProposalDiff proposal={proposal} styles={styles} />

      <section className="section">
        <h2 className="section-heading">{en ? "Automatic validation" : "Validación automática"}</h2>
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
            {en ? "Validate again" : "Volver a validar"}
          </button>
        )}
      </section>

      <details className="section payload-details"><summary>{en ? "View technical payload" : "Ver payload técnico"}</summary><pre className="payload">{JSON.stringify(proposal.payload, null, 2)}</pre></details>

      <section className="section">
        <h2 className="section-heading">
          {en ? "Review" : "Revisión"} {proposal.reviews.length > 0 && `· ${proposal.reviews.length}`}
        </h2>

        {proposal.reviews.length === 0 ? (
          <p className="empty">{en ? "No one has reviewed it yet." : "Nadie la ha revisado todavía."}</p>
        ) : (
          <ul className="reviews">
            {proposal.reviews.map((entry) => (
              <li key={entry.id}>
                <span className="review-who">{entry.reviewer.username}</span>
                <span className={`state state-decision-${entry.decision}`}>
                  {(en ? DECISION_LABEL_EN : DECISION_LABEL)[entry.decision].toLowerCase()}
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
            <h2>{en ? "Could not complete the action" : "No se pudo completar"}</h2>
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
          en={en}
          comment={comment}
          onComment={setComment}
          onReview={review}
          onMerge={merge}
        />}

        {proposal.canEditPayload && (
          <p className="action-note">
            {en ? "You are the author:" : "Eres el autor:"}{" "}
            <a
              href={hrefFor({ view: "proposals" })}
              onClick={(event) => {
                event.preventDefault();
                navigate({ view: "proposals" });
              }}
            >
              {en ? "you can correct the payload" : "puedes corregir el payload"}
            </a>{" "}
            {en ? "through the API while it remains open." : "desde la API mientras siga abierta."}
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
  en: boolean;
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
  en,
}: ActionProps) {
  if (actingUser === null) {
    return (
      <p className="action-note">
        {en ? "You are viewing this proposal read-only. Reviewing and merging require a reviewer account." : "Estás viendo la propuesta en solo lectura. Revisar y fusionar exige entrar con una cuenta con rol de revisión."}
      </p>
    );
  }

  if (isAuthor) {
    return (
      <p className="action-note">
        {en ? "This is your proposal. Another person must review it." : "Es tu propuesta. La revisión la hace otra persona."}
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
        {en ? `Your role (${actingUser.role}) cannot review proposals. Reviewer or admin is required.` : `Tu rol (${actingUser.role}) no permite revisar. Hace falta «revisor» o «admin».`}
      </p>
    );
  }

  return (
    <div className="actions">
      <label className="field">
        <span className="field-label">{en ? "Comment (optional)" : "Comentario (opcional)"}</span>
        <textarea
          rows={2}
          value={comment}
          onChange={(event) => onComment(event.target.value)}
          placeholder={en ? "What you reviewed or what needs correction" : "Qué has mirado o qué hay que corregir"}
        />
      </label>

      <div className="action-row">
        <button
          type="button"
          className="button is-primary"
          disabled={busy || !proposal.canReview || blocked}
          onClick={() => onReview("approve")}
          title={blocked ? (en ? "Automatic validation found errors" : "La validación automática encontró errores") : undefined}
        >
          {proposal.kind === "edit_concept" && proposal.contentLocale === "en"
            ? (en ? "Approve and apply" : "Aprobar y aplicar")
            : (en ? "Approve" : "Aprobar")}
        </button>
        <button
          type="button"
          className="button"
          disabled={busy || blocked}
          onClick={() => onReview("request_changes")}
        >
          {en ? "Request changes" : "Pedir cambios"}
        </button>
        <button
          type="button"
          className="button is-danger"
          disabled={busy}
          onClick={() => onReview("reject")}
        >
          {en ? "Reject" : "Rechazar"}
        </button>
        <div className="action-spacer" />
        <button
          type="button"
          className="button is-merge"
          disabled={busy || !proposal.canMerge}
          onClick={onMerge}
          title={
            proposal.status !== "approved"
              ? (en ? "Only approved proposals can be merged" : "Solo se fusionan propuestas aprobadas")
              : undefined
          }
        >
          {en ? "Merge" : "Fusionar"}
        </button>
      </div>

      {blocked ? (
        <p className="action-note">
          {en ? "Automatic validation found errors, so the proposal cannot be approved. It can still be rejected." : "La validación automática encontró errores, así que la propuesta no puede aprobarse. Rechazarla sí se puede: no tiene sentido obligar a nadie a arreglar algo que se va a descartar."}
        </p>
      ) : proposal.status !== "approved" ? (
        <p className="action-note">
          {en ? "Merge becomes available once the proposal is approved." : "Fusionar se habilita cuando la propuesta está aprobada."}
        </p>
      ) : null}
    </div>
  );
}
