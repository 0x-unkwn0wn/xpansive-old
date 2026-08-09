/**
 * Formulario de propuesta.
 *
 * Un solo componente para los cuatro tipos que la interfaz abre, porque el
 * esqueleto (quien propone, validar al enviar, ir al detalle) es identico y solo
 * cambian los campos.
 *
 * En una edicion los campos vienen rellenos con la version vigente: asi el autor
 * ve lo que hay y cambia lo que quiera, en vez de escribir un diff a ciegas. Se
 * envian solo los campos que de verdad cambian, que es lo que el motor espera
 * como payload de edicion.
 */
import { useEffect, useRef, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import type {
  ConceptDetail,
  ConceptKind,
  ConceptSummary,
  KnowledgeSpace,
  RelationType,
  User,
} from "../api/types.js";
import { EvidenceEditor, type EvidenceDraft } from "../components/EvidenceEditor.js";
import { ValidationReportPanel } from "../components/ValidationReportPanel.js";
import {
  hrefFor,
  navigate,
  type ProposeKind,
  type RelationTriple,
} from "../router.js";
import { KIND_LABEL } from "../proposalLabels.js";
import { useI18n } from "../i18n.js";

interface Props {
  kind: ProposeKind;
  /** Concepto sobre el que se actua. null en las propuestas de arista. */
  slug: string | null;
  /** La arista sobre la que se actua, cuando la propuesta es de arista. */
  triple?: RelationTriple;
  actingUser: User | null;
}

interface FormState {
  knowledgeSpace: string;
  slug: string;
  name: string;
  conceptKind: string;
  aliases: string;
  summary: string;
  body: string;
  reason: string;
  relationType: string;
  targetSlug: string;
  evidence: EvidenceDraft[];
}

const EMPTY: FormState = {
  knowledgeSpace: "computer-science",
  slug: "",
  name: "",
  conceptKind: "",
  aliases: "",
  summary: "",
  body: "",
  reason: "",
  relationType: "",
  targetSlug: "",
  evidence: [],
};

/**
 * Los cuatro campos de un concepto que SI son de idioma. `kind` y `evidence`
 * son estructurales y viven solo en español canónico (conceptPayload.ts los
 * rechaza fuera de "es"), así que no forman parte de esto.
 */
interface LocalizedDraft {
  name: string;
  aliases: string;
  summary: string;
  body: string;
}
const EMPTY_DRAFT: LocalizedDraft = { name: "", aliases: "", summary: "", body: "" };
function toDraft(source: { name: string; aliases: string[]; summary: string | null; body: string | null }): LocalizedDraft {
  return { name: source.name, aliases: source.aliases.join(", "), summary: source.summary ?? "", body: source.body ?? "" };
}

const TITLE: Record<ProposeKind, string> = {
  create_concept: "Proponer un concepto nuevo",
  edit_concept: "Proponer una edición",
  deprecate_concept: "Proponer deprecar el concepto",
  create_relation: "Conectar con otro concepto",
  edit_relation: "Reclasificar la conexión",
  deprecate_relation: "Proponer retirar la conexión",
};
const TITLE_EN: Record<ProposeKind, string> = {
  create_concept: "Propose a new concept", edit_concept: "Propose an edit",
  deprecate_concept: "Propose deprecating the concept", create_relation: "Connect another concept",
  edit_relation: "Reclassify the connection", deprecate_relation: "Propose withdrawing the connection",
};

export function ProposeView({ kind, slug, triple, actingUser }: Props) {
  const { locale: interfaceLocale } = useI18n();
  const en = interfaceLocale === "en";
  const [form, setForm] = useState<FormState>(EMPTY);
  const [kinds, setKinds] = useState<ConceptKind[]>([]);
  const [types, setTypes] = useState<RelationType[]>([]);
  const [concepts, setConcepts] = useState<ConceptSummary[]>([]);
  const [spaces, setSpaces] = useState<KnowledgeSpace[]>([]);
  const [current, setCurrent] = useState<ConceptDetail | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);

  // El idioma de CONTENIDO que se edita es una eleccion explicita del autor,
  // independiente del idioma de la interfaz: nunca se deduce del selector de
  // la cabecera (que solo traduce botones y etiquetas), ni del idioma
  // preferido de la cuenta, ni de si ya existe traduccion. Arranca en el
  // idioma de lectura actual como sugerencia comoda -- lo mas probable es que
  // quien esta leyendo en ingles quiera corregir el ingles -- pero a partir de
  // ahi vive en su propio estado: cambiar el idioma de la cabecera despues no
  // lo vuelve a tocar.
  const [contentLocale, setContentLocale] = useState<"es" | "en">(interfaceLocale);

  // Un borrador POR IDIOMA, para que alternar el selector durante la edicion
  // nunca haga que el texto de un idioma se guarde sobre el otro. `originals`
  // es la foto tal cual se cargo cada idioma, sin tocar despues: es la base
  // contra la que se calcula que cambio de verdad al construir el payload.
  const [edits, setEdits] = useState<Record<"es" | "en", LocalizedDraft | null>>({ es: null, en: null });
  const [originals, setOriginals] = useState<Record<"es" | "en", LocalizedDraft | null>>({ es: null, en: null });
  const loadedLocales = useRef<Set<"es" | "en">>(new Set());

  useEffect(() => {
    // Una sola carga y sin dominio: clasificaciones, tipos y conceptos son
    // unicos para todo el catalogo desde la 0014.
    Promise.all([api.conceptKinds(), api.relationTypes(), api.concepts(), api.knowledgeSpaces()]).then(
      ([loadedKinds, loadedTypes, loadedConcepts, loadedSpaces]) => {
        setKinds(loadedKinds);
        setTypes(loadedTypes);
        setConcepts(loadedConcepts.items);
        setSpaces(loadedSpaces);
      },
    );
  }, []);

  // Aqui habia una segunda lista de conceptos, la del dominio de destino, y un
  // selector para elegirlo: sin ella una arista no podia cruzar. Con un solo
  // catalogo el destino sale de la misma lista que el origen.

  // El contenido canonico (espanol) se carga una vez por slug, pidiendolo
  // explicito en vez de dejar que responda en el idioma que marque la
  // cabecera Accept-Language: aqui hace falta el espanol siempre, sea cual
  // sea el idioma de lectura de quien esta editando.
  useEffect(() => {
    loadedLocales.current = new Set();
    setEdits({ es: null, en: null });
    setOriginals({ es: null, en: null });
    if (slug === null) { setCurrent(null); return; }
    api.concept(slug, "es").then((concept) => {
      setCurrent(concept);
      // La clasificacion no es de idioma: vive en espanol canonico siempre,
      // asi que se arranca aqui y no en el borrador por idioma.
      setForm((state) => ({ ...state, conceptKind: concept.kind?.code ?? "" }));
    });
  }, [slug]);

  // El borrador editable de cada idioma se carga bajo demanda, solo cuando el
  // autor lo selecciona, y solo una vez: volver a "es" y otra vez a "en" no
  // debe repetir la peticion ni pisar lo que ya se estaba escribiendo.
  useEffect(() => {
    if (slug === null || kind !== "edit_concept") return;
    if (loadedLocales.current.has(contentLocale)) return;
    loadedLocales.current.add(contentLocale);
    const load = contentLocale === "es"
      ? api.concept(slug, "es").then(toDraft)
      : api.conceptTranslation(slug, "en").then(toDraft).catch(() => EMPTY_DRAFT);
    load.then((draft) => {
      setOriginals((state) => ({ ...state, [contentLocale]: draft }));
      setEdits((state) => ({ ...state, [contentLocale]: draft }));
    });
  }, [slug, kind, contentLocale]);

  const draft = edits[contentLocale] ?? EMPTY_DRAFT;
  const loadingContent = kind === "edit_concept" && edits[contentLocale] === null;

  function updateDraft<K extends keyof LocalizedDraft>(field: K, value: LocalizedDraft[K]): void {
    setEdits((state) => ({ ...state, [contentLocale]: { ...(state[contentLocale] ?? EMPTY_DRAFT), [field]: value } }));
  }

  // En una reclasificacion el selector arranca en el tipo que la arista tiene
  // hoy: se ve de que se parte, y el motor rechaza una edicion que no cambie
  // nada, asi que dejarlo vacio solo escondia esa regla.
  useEffect(() => {
    if (triple === undefined) return;
    setForm((state) => ({ ...state, relationType: triple.relationType }));
  }, [triple]);

  function update<K extends keyof FormState>(field: K, value: FormState[K]): void {
    setForm((state) => ({ ...state, [field]: value }));
  }

  function buildBody(): Parameters<typeof api.createProposal>[0] {
    const evidence = form.evidence
      .filter((item) => item.title.trim() !== "")
      .map((item) => ({
        source: {
          title: item.title.trim(),
          sourceType: item.sourceType,
          ...(item.url.trim() !== "" ? { url: item.url.trim() } : {}),
          ...(item.url.trim() === "" ? { citation: item.title.trim() } : {}),
        },
      }));

    if (kind === "create_concept") {
      return {
        kind: "create_concept",
        payload: {
          knowledgeSpace: form.knowledgeSpace,
          slug: form.slug.trim(),
          name: form.name.trim(),
          kind: form.conceptKind,
          summary: form.summary.trim(),
          ...(form.aliases.trim() !== ""
            ? { aliases: form.aliases.split(",").map((a) => a.trim()).filter(Boolean) }
            : {}),
          ...(form.body.trim() !== "" ? { body: form.body.trim() } : {}),
          ...(evidence.length > 0 ? { evidence } : {}),
        },
      };
    }

    if (kind === "create_relation") {
      return {
        kind: "create_relation",
        payload: {
          sourceSlug: slug ?? "",
          relationType: form.relationType,
          targetSlug: form.targetSlug,
          ...(evidence.length > 0 ? { evidence } : {}),
        },
      };
    }

    if (kind === "deprecate_concept") {
      return {
        kind: "deprecate_concept",
        targetSlug: slug ?? "",
        payload: { reason: form.reason.trim() },
      };
    }

    // Las dos de arista se identifican por el trio, no por un slug: una relacion
    // no tiene. El motor acepta tambien targetRelationId, pero el trio es lo que
    // se puede leer en la URL y en el propio formulario.
    if (kind === "deprecate_relation" || kind === "edit_relation") {
      const target = triple ?? { sourceSlug: "", relationType: "", targetSlug: "" };
      return kind === "deprecate_relation"
        ? {
            kind: "deprecate_relation",
            target,
            payload: { reason: form.reason.trim() },
          }
        : {
            kind: "edit_relation",
            target,
            // Solo el tipo. Cambiar los extremos no corrige esta afirmacion,
            // hace otra: para eso se depreca esta y se crea la nueva.
            payload: {
              relationType: form.relationType,
              ...(evidence.length > 0 ? { evidence } : {}),
            },
          };
    }

    // Edicion: solo lo que difiere del ORIGINAL DEL MISMO IDIOMA que se cargo
    // al abrir ese idioma, nunca contra el otro. `locale` es explicito y sale
    // de la eleccion del autor (`contentLocale`), no del idioma de interfaz.
    const original = originals[contentLocale] ?? EMPTY_DRAFT;
    const payload: Record<string, unknown> = { locale: contentLocale };
    if (draft.name.trim() !== original.name) payload["name"] = draft.name.trim();
    if (contentLocale === "es" && current !== null && form.conceptKind !== (current.kind?.code ?? "")) {
      payload["kind"] = form.conceptKind;
    }
    if (draft.summary.trim() !== original.summary) payload["summary"] = draft.summary.trim();
    if (draft.body.trim() !== original.body) payload["body"] = draft.body.trim();
    const aliases = draft.aliases.split(",").map((a) => a.trim()).filter(Boolean);
    const originalAliases = original.aliases.split(",").map((a) => a.trim()).filter(Boolean);
    if (JSON.stringify(aliases) !== JSON.stringify(originalAliases)) {
      payload["aliases"] = aliases;
    }
    if (contentLocale === "es" && evidence.length > 0) payload["evidence"] = evidence;

    return { kind: "edit_concept", targetSlug: slug ?? "", payload };
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setFailure(null);
    try {
      const created = await api.createProposal(buildBody());
      navigate({ view: "proposal", id: created.id });
    } catch (cause: unknown) {
      // Todo se muestra: relanzar lo que no fuera un ApiError dejaba el
      // formulario en silencio, como si el envio no hubiera pasado.
      setFailure(asApiError(cause));
    } finally {
      setSubmitting(false);
    }
  }

  // Red de seguridad: App ya no enruta aqui sin sesion. Se conserva porque el
  // formulario no puede construir una propuesta sin autor, y quedarse en blanco
  // seria peor que decirlo.
  if (actingUser === null) {
    return (
      <div className="notice">
        <h2>{en ? "Sign-in required" : "Hace falta una cuenta"}</h2>
        <p>{en ? "Sign in from the header to propose a change." : "Entra desde la cabecera para proponer un cambio."}</p>
      </div>
    );
  }

  // El origen se excluye de los destinos: una arista no puede empezar y acabar
  // en el mismo concepto, y ahora un slug identifica uno solo. Antes habia que
  // comprobar ademas el dominio, porque dos homonimos eran conceptos distintos.
  const others = concepts.filter((concept) => concept.slug !== slug);
  // Desde una accion sobre arista se vuelve al articulo de su origen, que es
  // desde donde se abre casi siempre y siempre existe.
  const backSlug = slug ?? triple?.sourceSlug ?? null;

  return (
    <form className="article" onSubmit={submit}>
      <div className="article-meta">
        {backSlug !== null ? (
          <a className="article-slug" href={hrefFor({ view: "article", slug: backSlug })}>
            ← /{backSlug}
          </a>
        ) : (
          <a className="article-slug" href={hrefFor({ view: "index" })}>
            ← {en ? "catalog" : "catálogo"}
          </a>
        )}
        <span>{en ? TITLE_EN[kind] : KIND_LABEL[kind]}</span>
      </div>

      <h1 className="article-title">
        {/* La etiqueta de idioma dice que CONTENIDO se edita (contentLocale),
            no en que idioma esta leyendo la pagina quien edita: son cosas
            independientes desde que el selector de abajo existe. */}
        {(en ? TITLE_EN : TITLE)[kind]}{kind === "edit_concept" ? ` · ${contentLocale === "en" ? "English" : "Español"}` : ""}
      </h1>
      <p className="article-aliases">
        <span>{en ? "proposed by" : "propone"} {actingUser.username}</span>
        <span>{en ? "validated on submission" : "se validará al enviarla"}</span>
      </p>

      {kind === "edit_concept" && (
        <Field
          label={en ? "Content language" : "Idioma del contenido"}
          hint={
            en
              ? "Which language version of this concept you are correcting. Independent from the interface language above — switching it loads that language's own draft and never touches the other one."
              : "Qué versión de idioma de este concepto estás corrigiendo. Es independiente del idioma de la interfaz de arriba: cambiarlo carga el borrador propio de ese idioma y nunca toca el otro."
          }
        >
          <select
            value={contentLocale}
            onChange={(e) => setContentLocale(e.target.value as "es" | "en")}
          >
            <option value="es">{en ? "Spanish (canonical)" : "Español (canónico)"}</option>
            <option value="en">{en ? "English (translation)" : "Inglés (traducción)"}</option>
          </select>
        </Field>
      )}

      {kind === "create_concept" && (
        <>
          <Field label={en ? "Knowledge space" : "Espacio de conocimiento"} hint={en ? "The concept will be shared across this space's areas." : "El concepto se compartirá entre las áreas de este espacio."}>
            <select value={form.knowledgeSpace} onChange={(e) => update("knowledgeSpace", e.target.value)} required>
              {spaces.map((space) => <option key={space.id} value={space.code}>{space.name}</option>)}
            </select>
          </Field>
          <Field label="Slug" hint={en ? "The public URL. Permanent and cannot be changed later." : "La URL pública. Fijo de por vida: no se puede cambiar después."}>
            <input
              value={form.slug}
              onChange={(e) => update("slug", e.target.value)}
              placeholder="quic"
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              required
            />
          </Field>
          <Field label={en ? "Name" : "Nombre"}>
            <input
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              placeholder="QUIC"
              required
            />
          </Field>
        </>
      )}

      {(kind === "create_concept" || kind === "edit_concept") && (
        <>
          {kind === "edit_concept" && (
            <Field label={en ? "Name" : "Nombre"}>
              <input
                value={draft.name}
                onChange={(e) => updateDraft("name", e.target.value)}
                disabled={loadingContent}
                required
              />
            </Field>
          )}
          <Field
            label={en ? "Classification" : "Clasificación"}
            hint={kind === "edit_concept" && contentLocale !== "es"
              ? (en ? "Structural: only editable from the Spanish content." : "Es estructural: solo se edita desde el contenido en español.")
              : undefined}
          >
            <select
              value={form.conceptKind}
              onChange={(e) => update("conceptKind", e.target.value)}
              required={kind === "create_concept"}
              disabled={kind === "edit_concept" && contentLocale !== "es"}
            >
              <option value="">—</option>
              {kinds.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Alias" hint={en ? "Comma-separated." : "Separados por comas."}>
            <input
              value={kind === "edit_concept" ? draft.aliases : form.aliases}
              onChange={(e) => (kind === "edit_concept" ? updateDraft("aliases", e.target.value) : update("aliases", e.target.value))}
              disabled={kind === "edit_concept" && loadingContent}
              placeholder="Quick UDP Internet Connections"
            />
          </Field>
          <Field label={en ? "Summary" : "Resumen"} hint={en ? "One or two sentences. This is read first." : "Una o dos frases. Es lo que se lee primero."}>
            <textarea
              rows={3}
              value={kind === "edit_concept" ? draft.summary : form.summary}
              onChange={(e) => (kind === "edit_concept" ? updateDraft("summary", e.target.value) : update("summary", e.target.value))}
              disabled={kind === "edit_concept" && loadingContent}
              required={kind === "create_concept"}
            />
          </Field>
          <Field label={en ? "In depth" : "Desarrollo"} hint={en ? "Optional. Separate paragraphs with a blank line." : "Opcional. Los párrafos se separan con una línea en blanco."}>
            <textarea
              rows={8}
              value={kind === "edit_concept" ? draft.body : form.body}
              onChange={(e) => (kind === "edit_concept" ? updateDraft("body", e.target.value) : update("body", e.target.value))}
              disabled={kind === "edit_concept" && loadingContent}
            />
          </Field>
        </>
      )}

      {kind === "create_relation" && (
        <>
          <Field label={en ? "Source" : "Origen"}>
            <input value={slug ?? ""} readOnly />
          </Field>
          <Field label={en ? "Relationship type" : "Tipo de relación"}>
            <select
              value={form.relationType}
              onChange={(e) => update("relationType", e.target.value)}
              required
            >
              <option value="">—</option>
              {types.map((type) => (
                <option key={type.code} value={type.code}>
                  {type.label} ({type.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label={en ? "Target" : "Destino"}>
            <select
              value={form.targetSlug}
              onChange={(e) => update("targetSlug", e.target.value)}
              required
            >
              <option value="">—</option>
              {others.map((concept) => (
                <option key={concept.slug} value={concept.slug}>
                  {concept.name} (/{concept.slug})
                </option>
              ))}
            </select>
          </Field>
        </>
      )}

      {kind === "deprecate_concept" && (
        <Field
          label={en ? "Reason" : "Motivo"}
          hint={en ? "Stored in the proposal for auditing. At least 10 characters." : "Queda en la propuesta como auditoría. Mínimo 10 caracteres."}
        >
          <textarea
            rows={3}
            value={form.reason}
            onChange={(e) => update("reason", e.target.value)}
            minLength={10}
            required
          />
        </Field>
      )}

      {(kind === "edit_relation" || kind === "deprecate_relation") &&
        triple !== undefined && (
          <Field
            label={en ? "Connection" : "La conexión"}
            hint={en ? "Endpoints cannot be edited. Changing them creates a different statement; withdraw this one and create another." : "Los extremos no se editan: son el sujeto de la afirmación. Cambiarlos no la corrige, hace otra distinta; para eso se retira esta y se crea la nueva."}
          >
            <input
              value={`${triple.sourceSlug} ${triple.relationType} ${triple.targetSlug}`}
              readOnly
            />
          </Field>
        )}

      {kind === "edit_relation" && (
        <Field
          label={en ? "New type" : "Tipo nuevo"}
          hint={en ? "Reclassification corrects the same statement about the same concepts. It must differ from the current type." : "Reclasificar corrige la misma afirmación sobre los mismos conceptos. Tiene que ser distinto del actual."}
        >
          <select
            value={form.relationType}
            onChange={(e) => update("relationType", e.target.value)}
            required
          >
            <option value="">—</option>
            {types.map((type) => (
              <option key={type.code} value={type.code}>
                {type.label} ({type.code})
              </option>
            ))}
          </select>
        </Field>
      )}

      {kind === "deprecate_relation" && (
        <Field
          label={en ? "Reason" : "Motivo"}
          hint={en ? "The edge is retained as deprecated in graph history. At least 10 characters." : "La arista no se borra: pasa a deprecada y queda en la historia del grafo. Mínimo 10 caracteres."}
        >
          <textarea
            rows={3}
            value={form.reason}
            onChange={(e) => update("reason", e.target.value)}
            minLength={10}
            required
          />
        </Field>
      )}

      {kind !== "deprecate_concept" && kind !== "deprecate_relation" &&
        // La evidencia es estructural: el backend la rechaza fuera de "es"
        // (conceptPayload.ts), asi que no tiene sentido ofrecerla al corregir
        // una traduccion.
        !(kind === "edit_concept" && contentLocale !== "es") && (
        <section className="section">
          <h2 className="section-heading">{en ? "Sources" : "Fuentes"}</h2>
          <p className="field-hint" style={{ marginTop: 0 }}>
            {en ? "Nothing should be published without supporting evidence. If you add none, the engine will warn the reviewer." : "Nada debería publicarse sin respaldo. Si no añades ninguna, el motor avisará al revisor."}
          </p>
          <EvidenceEditor
            value={form.evidence}
            onChange={(evidence) => update("evidence", evidence)}
          />
        </section>
      )}

      {failure !== null && (
        // No es un ErrorNotice: cuando el fallo es de validacion, el informe
        // vale mas que el mensaje y se rinde entero debajo.
        <div className="notice is-error" role="alert">
          <h2>{en ? "The proposal could not be created" : "La propuesta no se creó"}</h2>
          <p>{failure.message}</p>
          {failure.report !== null && (
            <div style={{ marginTop: "1rem" }}>
              <ValidationReportPanel report={failure.report} />
            </div>
          )}
        </div>
      )}

      <div className="action-row" style={{ marginTop: "2rem" }}>
        <button type="submit" className="button is-primary" disabled={submitting || loadingContent}>
          {submitting
            ? (en ? "Submitting…" : "Enviando…")
            : loadingContent
              ? (en ? "Loading content…" : "Cargando el contenido…")
              : (en ? "Open proposal" : "Abrir la propuesta")}
        </button>
        <a
          className="button is-quiet"
          href={
            slug !== null
              ? hrefFor({ view: "article", slug })
              : hrefFor({ view: "index" })
          }
        >
          {en ? "Cancel" : "Cancelar"}
        </a>
      </div>
    </form>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint !== undefined && <span className="field-hint">{hint}</span>}
    </label>
  );
}
