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
import { useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import type {
  ConceptDetail,
  ConceptKind,
  ConceptSummary,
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

interface Props {
  domain: string;
  kind: ProposeKind;
  /** Concepto sobre el que se actua. null en las propuestas de arista. */
  slug: string | null;
  /** La arista sobre la que se actua, cuando la propuesta es de arista. */
  triple?: RelationTriple;
  actingUser: User | null;
}

interface FormState {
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

const TITLE: Record<ProposeKind, string> = {
  create_concept: "Proponer un concepto nuevo",
  edit_concept: "Proponer una edicion",
  deprecate_concept: "Proponer deprecar el concepto",
  create_relation: "Conectar con otro concepto",
  edit_relation: "Reclasificar la conexion",
  deprecate_relation: "Proponer retirar la conexion",
};

export function ProposeView({ domain, kind, slug, triple, actingUser }: Props) {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [kinds, setKinds] = useState<ConceptKind[]>([]);
  const [types, setTypes] = useState<RelationType[]>([]);
  const [concepts, setConcepts] = useState<ConceptSummary[]>([]);
  const [current, setCurrent] = useState<ConceptDetail | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<ApiError | null>(null);

  useEffect(() => {
    Promise.all([
      api.conceptKinds(domain),
      api.relationTypes(domain),
      api.concepts(domain),
    ]).then(([loadedKinds, loadedTypes, loadedConcepts]) => {
      setKinds(loadedKinds);
      setTypes(loadedTypes);
      setConcepts(loadedConcepts.items);
    });
  }, [domain]);

  // En edicion y deprecacion se parte del contenido vigente.
  useEffect(() => {
    if (slug === null) return;
    api.concept(domain, slug).then((concept) => {
      setCurrent(concept);
      if (kind === "edit_concept") {
        setForm((state) => ({
          ...state,
          name: concept.name,
          conceptKind: concept.kind?.code ?? "",
          aliases: concept.aliases.join(", "),
          summary: concept.summary ?? "",
          body: concept.body ?? "",
        }));
      }
    });
  }, [domain, slug, kind]);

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
          domain,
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
          domain,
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
        domain,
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
            domain,
            target,
            payload: { reason: form.reason.trim() },
          }
        : {
            kind: "edit_relation",
            domain,
            target,
            // Solo el tipo. Cambiar los extremos no corrige esta afirmacion,
            // hace otra: para eso se depreca esta y se crea la nueva.
            payload: {
              relationType: form.relationType,
              ...(evidence.length > 0 ? { evidence } : {}),
            },
          };
    }

    // Edicion: solo lo que difiere de la version vigente. Mandar campos sin
    // cambios haria que el motor rechazara la propuesta por no cambiar nada.
    const payload: Record<string, unknown> = {};
    if (current !== null) {
      if (form.name.trim() !== current.name) payload["name"] = form.name.trim();
      if (form.conceptKind !== (current.kind?.code ?? "")) {
        payload["kind"] = form.conceptKind;
      }
      if (form.summary.trim() !== (current.summary ?? "")) {
        payload["summary"] = form.summary.trim();
      }
      if (form.body.trim() !== (current.body ?? "")) payload["body"] = form.body.trim();
      const aliases = form.aliases.split(",").map((a) => a.trim()).filter(Boolean);
      if (JSON.stringify(aliases) !== JSON.stringify(current.aliases)) {
        payload["aliases"] = aliases;
      }
    }
    if (evidence.length > 0) payload["evidence"] = evidence;

    return { kind: "edit_concept", domain, targetSlug: slug ?? "", payload };
  }

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSubmitting(true);
    setFailure(null);
    try {
      const created = await api.createProposal(buildBody());
      navigate({ view: "proposal", domain, id: created.id });
    } catch (cause: unknown) {
      // Todo se muestra: relanzar lo que no fuera un ApiError dejaba el
      // formulario en silencio, como si el envio no hubiera pasado.
      setFailure(asApiError(cause));
    } finally {
      setSubmitting(false);
    }
  }

  if (actingUser === null) {
    return (
      <div className="notice">
        <h2>Elige quien propone</h2>
        <p>
          Usa «Actuando como» en la cabecera. En el MVP no hay login: se elige uno
          de los usuarios sembrados y su id viaja en la cabecera <code>X-User-Id</code>.
        </p>
      </div>
    );
  }

  const others = concepts.filter((concept) => concept.slug !== slug);
  // Desde una accion sobre arista se vuelve al articulo de su origen, que es
  // desde donde se abre casi siempre y siempre existe.
  const backSlug = slug ?? triple?.sourceSlug ?? null;

  return (
    <form className="article" onSubmit={submit}>
      <div className="article-meta">
        {backSlug !== null ? (
          <a
            className="article-slug"
            href={hrefFor({ view: "article", domain, slug: backSlug })}
          >
            ← /{domain}/{backSlug}
          </a>
        ) : (
          <a className="article-slug" href={hrefFor({ view: "index", domain })}>
            ← {domain}
          </a>
        )}
        <span>{KIND_LABEL[kind]}</span>
      </div>

      <h1 className="article-title">{TITLE[kind]}</h1>
      <p className="article-aliases">
        <span>propone {actingUser.username}</span>
        <span>se validara al enviarla</span>
      </p>

      {kind === "create_concept" && (
        <>
          <Field label="Slug" hint="La URL publica. Fijo de por vida: no se puede cambiar despues.">
            <input
              value={form.slug}
              onChange={(e) => update("slug", e.target.value)}
              placeholder="quic"
              pattern="[a-z0-9]+(-[a-z0-9]+)*"
              required
            />
          </Field>
          <Field label="Nombre">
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
            <Field label="Nombre">
              <input
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                required
              />
            </Field>
          )}
          <Field label="Clasificacion">
            <select
              value={form.conceptKind}
              onChange={(e) => update("conceptKind", e.target.value)}
              required={kind === "create_concept"}
            >
              <option value="">—</option>
              {kinds.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Alias" hint="Separados por comas.">
            <input
              value={form.aliases}
              onChange={(e) => update("aliases", e.target.value)}
              placeholder="Quick UDP Internet Connections"
            />
          </Field>
          <Field label="Resumen" hint="Una o dos frases. Es lo que se lee primero.">
            <textarea
              rows={3}
              value={form.summary}
              onChange={(e) => update("summary", e.target.value)}
              required={kind === "create_concept"}
            />
          </Field>
          <Field label="Desarrollo" hint="Opcional. Los parrafos se separan con una linea en blanco.">
            <textarea
              rows={8}
              value={form.body}
              onChange={(e) => update("body", e.target.value)}
            />
          </Field>
        </>
      )}

      {kind === "create_relation" && (
        <>
          <Field label="Origen">
            <input value={slug ?? ""} readOnly />
          </Field>
          <Field label="Tipo de relacion">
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
          <Field label="Destino">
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
          label="Motivo"
          hint="Queda en la propuesta como auditoria. Minimo 10 caracteres."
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
            label="La conexion"
            hint="Los extremos no se editan: son el sujeto de la afirmacion. Cambiarlos no la corrige, hace otra distinta — para eso se retira esta y se crea la nueva."
          >
            <input
              value={`${triple.sourceSlug} ${triple.relationType} ${triple.targetSlug}`}
              readOnly
            />
          </Field>
        )}

      {kind === "edit_relation" && (
        <Field
          label="Tipo nuevo"
          hint="Reclasificar corrige la misma afirmacion sobre los mismos conceptos. Tiene que ser distinto del actual."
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
          label="Motivo"
          hint="La arista no se borra: pasa a deprecada y queda en la historia del grafo. Minimo 10 caracteres."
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

      {kind !== "deprecate_concept" && kind !== "deprecate_relation" && (
        <section className="section">
          <h2 className="section-heading">Fuentes</h2>
          <p className="field-hint" style={{ marginTop: 0 }}>
            Nada deberia publicarse sin respaldo. Si no anades ninguna, el motor
            avisara al revisor.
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
          <h2>La propuesta no se creo</h2>
          <p>{failure.message}</p>
          {failure.report !== null && (
            <div style={{ marginTop: "1rem" }}>
              <ValidationReportPanel report={failure.report} domain={domain} />
            </div>
          )}
        </div>
      )}

      <div className="action-row" style={{ marginTop: "2rem" }}>
        <button type="submit" className="button is-primary" disabled={submitting}>
          {submitting ? "Enviando…" : "Abrir la propuesta"}
        </button>
        <a
          className="button is-quiet"
          href={
            slug !== null
              ? hrefFor({ view: "article", domain, slug })
              : hrefFor({ view: "index", domain })
          }
        >
          Cancelar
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
