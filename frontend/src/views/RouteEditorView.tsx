/**
 * Editor de una ruta.
 *
 * **El selector de conceptos busca en el catalogo GLOBAL.** No en "los conceptos
 * de este dominio", que es lo que hacia hasta la 0014 y lo que obligaba a
 * duplicar TCP para poder usarlo en una ruta de otra area. Anadir un concepto
 * aqui lo ENLAZA: no crea nada ni toca su ficha.
 *
 * De cada uso se editan solo el rol, el orden y el `context` — lo que es de esta
 * ruta. Para cambiar el concepto en si hay que ir a su ficha y abrir una
 * propuesta, que es otra accion y con revision detras. La interfaz las separa a
 * proposito: escribir en "Por que aqui" no puede parecerse a editar TCP para
 * todo el mundo.
 */
import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError, asApiError, describeError } from "../api/client.js";
import type {
  ConceptSummary,
  LearningPathConceptRole,
  LearningPathDetail,
  LearningPathStatus,
} from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { hrefFor, navigate } from "../router.js";
import { useI18n } from "../i18n.js";
import type { LearningPathType } from "../routeMetadata.js";

interface Props {
  domain: string;
  slug: string | null;
}

interface FormState {
  title: string;
  slug: string;
  description: string;
  difficulty: "beginner" | "intermediate" | "advanced";
  type: LearningPathType;
  estimatedMinutes: number;
  prerequisites: string;
  learningOutcome: string;
  status: LearningPathStatus;
}

interface DraftBlockConcept {
  conceptId: string;
  role: LearningPathConceptRole;
  /** Encuadre de ESTE uso. Lo unico del enlace que no pertenece al concepto. */
  context: string;
  required: boolean;
}

interface DraftBlock {
  uid: string;
  title: string;
  intro: string;
  concepts: DraftBlockConcept[];
  conceptToAdd: string;
}

const MAX_INTRO_WORDS = 120;

function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");
}

function move<T>(items: T[], from: number, to: number): T[] {
  const copy = [...items];
  const [item] = copy.splice(from, 1);
  if (item === undefined) return items;
  copy.splice(to, 0, item);
  return copy;
}

function wordCount(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

function newBlock(position: number): DraftBlock {
  return {
    uid: crypto.randomUUID(),
    title: `Bloque ${position}`,
    intro: "",
    concepts: [],
    conceptToAdd: "",
  };
}

export function RouteEditorView({ domain, slug }: Props) {
  const { locale } = useI18n(); const en = locale === "en";
  const [concepts, setConcepts] = useState<ConceptSummary[] | null>(null);
  const [route, setRoute] = useState<LearningPathDetail | null>(null);
  const [form, setForm] = useState<FormState>({
    title: "",
    slug: "",
    description: "",
    difficulty: "beginner",
    type: "main",
    estimatedMinutes: 60,
    prerequisites: "",
    learningOutcome: "",
    status: "draft",
  });
  const [blocks, setBlocks] = useState<DraftBlock[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  const [saveError, setSaveError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setError(null);
    setConcepts(null);
    setRoute(null);
    setBlocks([]);

    Promise.all([
      // Todo el catálogo del espacio, compartido por sus áreas, pero nunca el
      // catálogo de otro espacio de conocimiento.
      api.domains().then((items) => api.concepts({
        status: "published",
        knowledgeSpace: items.find((item) => item.code === domain)?.knowledgeSpace.code,
      })),
      slug === null ? Promise.resolve(null) : api.route(slug),
    ])
      .then(([conceptPage, loadedRoute]) => {
        if (cancelled) return;
        setConcepts(conceptPage.items);
        setRoute(loadedRoute);
        if (loadedRoute !== null) {
          setForm({
            title: loadedRoute.title,
            slug: loadedRoute.slug,
            description: loadedRoute.description,
            difficulty: loadedRoute.difficulty,
            type: loadedRoute.type,
            estimatedMinutes: loadedRoute.estimatedMinutes,
            prerequisites: loadedRoute.prerequisites.join("\n"),
            learningOutcome: loadedRoute.learningOutcome,
            status: loadedRoute.status,
          });
          setBlocks(
            loadedRoute.blocks.map((block) => ({
              uid: block.id,
              title: block.title,
              intro: block.intro,
              concepts: block.concepts.map((item) => ({
                conceptId: item.concept.id,
                role: item.role,
                context: item.context,
                required: item.required,
              })),
              conceptToAdd: "",
            })),
          );
        } else {
          setBlocks([newBlock(1)]);
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(asApiError(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [domain, slug]);

  const byId = useMemo(() => new Map((concepts ?? []).map((concept) => [concept.id, concept])), [concepts]);

  function updateTitle(value: string): void {
    setForm((current) => ({
      ...current,
      title: value,
      slug: slug === null ? slugify(value) : current.slug,
    }));
  }

  function updateBlock(uid: string, patch: Partial<DraftBlock>): void {
    setBlocks((current) =>
      current.map((block) => (block.uid === uid ? { ...block, ...patch } : block)),
    );
  }

  function addConcept(block: DraftBlock): void {
    if (block.conceptToAdd === "") return;
    updateBlock(block.uid, {
      concepts: [
        ...block.concepts,
        { conceptId: block.conceptToAdd, role: "primary", context: "", required: true },
      ],
      conceptToAdd: "",
    });
  }

  function removeConcept(block: DraftBlock, conceptIndex: number): void {
    updateBlock(block.uid, {
      concepts: block.concepts.filter((_, index) => index !== conceptIndex),
    });
  }

  async function save(event: FormEvent): Promise<void> {
    event.preventDefault();
    setSaveError("");
    setSaving(true);

    try {
      if (blocks.length === 0) {
        throw new Error("La ruta necesita al menos un bloque.");
      }
      const longBlock = blocks.find((block) => wordCount(block.intro) > MAX_INTRO_WORDS);
      if (longBlock !== undefined) {
        throw new Error(`El bloque "${longBlock.title}" supera las ${MAX_INTRO_WORDS} palabras.`);
      }
      const emptyBlock = blocks.find((block) => block.concepts.length === 0);
      if (emptyBlock !== undefined) {
        throw new Error(`El bloque "${emptyBlock.title}" necesita al menos un concepto.`);
      }
      const withoutPrimary = blocks.find(
        (block) => !block.concepts.some((concept) => concept.role === "primary"),
      );
      if (withoutPrimary !== undefined) {
        throw new Error(`El bloque "${withoutPrimary.title}" necesita un concepto primary.`);
      }

      const proposal = await api.createProposal({
        kind: route === null ? "create_path" : "edit_path",
        ...(route === null ? {} : { targetPathSlug: route.slug }),
        payload: {
          domain,
          title: form.title,
          slug: form.slug,
          description: form.description,
          difficulty: form.difficulty,
          type: form.type,
          estimatedMinutes: form.estimatedMinutes,
          prerequisites: form.prerequisites.split("\n").map((item) => item.trim()).filter(Boolean),
          learningOutcome: form.learningOutcome,
          status: form.status,
          blocks: blocks.map((block, index) => ({
          position: index + 1,
          title: block.title,
          intro: block.intro,
          concepts: block.concepts,
          })),
        },
      });
      navigate({ view: "proposal", id: proposal.id });
    } catch (cause: unknown) {
      setSaveError(describeError(cause));
    } finally {
      setSaving(false);
    }
  }

  if (error !== null) return <ErrorNotice title={en ? "Could not load the editor" : "No se pudo cargar el editor"} cause={error} />;
  if (concepts === null || (slug !== null && route === null)) {
    return <p className="loading">{en ? "Loading..." : "Cargando..."}</p>;
  }

  return (
    <form className="route-editor" onSubmit={save}>
      <div className="page-heading">
        <div>
          <h1>{route === null ? (en ? "New path" : "Nueva ruta") : (en ? "Edit path" : "Editar ruta")}</h1>
          <p className="overview-lede">
            {en ? "A path guides the reading order. Blocks introduce concepts; technical explanations remain in concept pages." : "Una ruta orienta el orden de lectura. El bloque prepara la apertura de conceptos; la explicación técnica vive en las fichas."}
          </p>
        </div>
        <a className="button is-quiet" href={hrefFor({ view: "routes", domain })}>
          {en ? "Back" : "Volver"}
        </a>
      </div>

      {saveError !== "" && (
        <div className="notice is-error">
          <h2>{en ? "Could not save" : "No se pudo guardar"}</h2>
          <p>{saveError}</p>
        </div>
      )}

      <section className="section">
        <h2 className="section-heading">{en ? "Metadata" : "Metadatos"}</h2>
        <label className="field">
          <span className="field-label">{en ? "Title" : "Título"}</span>
          <input value={form.title} onChange={(event) => updateTitle(event.target.value)} required />
        </label>
        <label className="field">
          <span className="field-label">Slug</span>
          <input
            value={form.slug}
            onChange={(event) => setForm((current) => ({ ...current, slug: event.target.value }))}
            readOnly={route !== null}
            required
          />
          <span className="field-hint">{en ? "The slug cannot be edited after creating the path." : "El slug no se edita después de crear la ruta."}</span>
        </label>
        <label className="field">
          <span className="field-label">{en ? "Description" : "Descripción"}</span>
          <textarea
            rows={4}
            value={form.description}
            onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
          />
        </label>
        <div className="route-metadata-fields">
          <label className="field">
            <span className="field-label">{en ? "Editorial type" : "Tipo editorial"}</span>
            <select value={form.type} onChange={(event) => setForm((current) => ({ ...current, type: event.target.value as LearningPathType }))}>
              <option value="fundamentals">{en ? "Fundamentals" : "Fundamentos"}</option>
              <option value="main">{en ? "Main" : "Principal"}</option>
              <option value="specialized">{en ? "Specialized" : "Especializada"}</option>
              <option value="cross-cutting">{en ? "Cross-cutting" : "Transversal"}</option>
              <option value="practical-architectural">{en ? "Practical / architectural" : "Práctica / arquitectónica"}</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">{en ? "Level" : "Nivel"}</span>
            <select value={form.difficulty} onChange={(event) => setForm((current) => ({ ...current, difficulty: event.target.value as FormState["difficulty"] }))}>
              <option value="beginner">{en ? "Beginner" : "Inicial"}</option>
              <option value="intermediate">{en ? "Intermediate" : "Intermedio"}</option>
              <option value="advanced">{en ? "Advanced" : "Avanzado"}</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">{en ? "Estimated duration (minutes)" : "Duración estimada (minutos)"}</span>
            <input type="number" min={1} max={10000} value={form.estimatedMinutes} onChange={(event) => setForm((current) => ({ ...current, estimatedMinutes: Number(event.target.value) }))} required />
          </label>
        </div>
        <label className="field">
          <span className="field-label">{en ? "What you will learn" : "Qué aprenderás"}</span>
          <textarea rows={3} maxLength={800} value={form.learningOutcome} onChange={(event) => setForm((current) => ({ ...current, learningOutcome: event.target.value }))} />
        </label>
        <label className="field">
          <span className="field-label">{en ? "Prerequisites" : "Requisitos previos"}</span>
          <textarea rows={3} value={form.prerequisites} onChange={(event) => setForm((current) => ({ ...current, prerequisites: event.target.value }))} placeholder={en ? "One per line" : "Uno por línea"} />
          <span className="field-hint">{en ? "One per line; shown before starting." : "Uno por línea; se mostrarán antes de empezar."}</span>
        </label>
        <label className="field">
          <span className="field-label">{en ? "Status" : "Estado"}</span>
          <select
            value={form.status}
            onChange={(event) =>
              setForm((current) => ({
                ...current,
                status: event.target.value as LearningPathStatus,
              }))
            }
          >
            <option value="draft">draft</option>
            <option value="published">published</option>
          </select>
        </label>
      </section>

      <section className="section">
        <div className="page-heading">
          <h2 className="section-heading">{en ? "Blocks" : "Bloques"} · {blocks.length}</h2>
          <button
            className="button"
            type="button"
            onClick={() => setBlocks((current) => [...current, newBlock(current.length + 1)])}
          >
            {en ? "Add block" : "Añadir bloque"}
          </button>
        </div>

        {blocks.length === 0 ? (
          <p className="empty">{en ? "Add at least one block to save the path." : "Añade al menos un bloque para guardar la ruta."}</p>
        ) : (
          <ol className="route-editor-list">
            {blocks.map((block, index) => {
              const selected = new Set(block.concepts.map((concept) => concept.conceptId));
              const available = (concepts ?? []).filter((concept) => !selected.has(concept.id));
              const isLast = index === blocks.length - 1;
              const introWords = wordCount(block.intro);
              return (
                <li className="route-editor-step" key={block.uid}>
                  <div className="route-editor-step-heading">
                    <span className="route-step-number">{index + 1}</span>
                    <label className="field">
                      <span className="field-label">{en ? "Block title" : "Título del bloque"}</span>
                      <input
                        value={block.title}
                        onChange={(event) => updateBlock(block.uid, { title: event.target.value })}
                        required
                      />
                    </label>
                    <span className="route-editor-actions">
                      <button
                        className="button is-quiet"
                        type="button"
                        disabled={index === 0}
                        onClick={() => setBlocks((current) => move(current, index, index - 1))}
                      >
                        {en ? "Move up" : "Subir"}
                      </button>
                      <button
                        className="button is-quiet"
                        type="button"
                        disabled={isLast}
                        onClick={() => setBlocks((current) => move(current, index, index + 1))}
                      >
                        {en ? "Move down" : "Bajar"}
                      </button>
                      <button
                        className="button is-danger"
                        type="button"
                        onClick={() =>
                          setBlocks((current) => current.filter((item) => item.uid !== block.uid))
                        }
                      >
                        {en ? "Remove" : "Quitar"}
                      </button>
                    </span>
                  </div>

                  <label className="field">
                    <span className="field-label">{en ? "Editorial text" : "Texto editorial"}</span>
                    <textarea
                      rows={4}
                      value={block.intro}
                      onChange={(event) => updateBlock(block.uid, { intro: event.target.value })}
                    />
                    <span className="field-hint">
                      {introWords}/{MAX_INTRO_WORDS} {en ? "words. Explain why these concepts should be studied now, without teaching them here." : "palabras. Responde por qué toca estudiar estos conceptos ahora, sin explicarlos."}
                    </span>
                  </label>

                  <div className="route-add-row">
                    <select
                      value={block.conceptToAdd}
                      onChange={(event) =>
                        updateBlock(block.uid, { conceptToAdd: event.target.value })
                      }
                    >
                      <option value="">{en ? "Select a concept from the catalog" : "Selecciona un concepto del catálogo"}</option>
                      {available.map((concept) => (
                        <option key={concept.id} value={concept.id}>
                          {concept.name} ({concept.slug})
                        </option>
                      ))}
                    </select>
                    <button
                      className="button"
                      type="button"
                      onClick={() => addConcept(block)}
                      disabled={block.conceptToAdd === ""}
                    >
                      {en ? "Add concept" : "Añadir concepto"}
                    </button>
                  </div>

                  {block.concepts.length === 0 ? (
                    <p className="empty">{en ? "This block needs at least one primary concept." : "Este bloque necesita al menos un concepto primary."}</p>
                  ) : (
                    <ul className="route-editor-concepts">
                      {block.concepts.map((item, conceptIndex) => {
                        const concept = byId.get(item.conceptId);
                        if (concept === undefined) return null;
                        const patchConcept = (patch: Partial<DraftBlockConcept>): void =>
                          updateBlock(block.uid, {
                            concepts: block.concepts.map((conceptItem, i) =>
                              i === conceptIndex ? { ...conceptItem, ...patch } : conceptItem,
                            ),
                          });

                        return (
                          <li key={`${item.conceptId}-${conceptIndex}`}>
                            <span className="route-editor-concept">
                              <strong>{concept.name}</strong>
                              <span>{concept.kind?.label ?? (en ? "No type" : "Sin tipo")}</span>
                              {/*
                                Editar el concepto es otra accion, con propuesta y
                                revision detras. Se enlaza en vez de ofrecerse aqui
                                para que no se confunda con editar este uso.
                              */}
                              <a
                                className="connection-action"
                                href={hrefFor({ view: "article", slug: concept.slug })}
                              >
                                {en ? "View global concept →" : "Ver ficha global →"}
                              </a>
                            </span>
                            <select
                              value={item.role}
                              onChange={(event) =>
                                patchConcept({
                                  role: event.target.value as LearningPathConceptRole,
                                })
                              }
                            >
                              <option value="primary">primary</option>
                              <option value="support">support</option>
                            </select>
                            <label className="field is-inline">
                              <span className="field-label">{en ? "Why here" : "Por qué aquí"}</span>
                              <input
                                value={item.context}
                                maxLength={600}
                                placeholder={en ? "Identify SYN scans and anomalous sessions" : "Identificar SYN scans y sesiones anómalas"}
                                onChange={(event) =>
                                  patchConcept({ context: event.target.value })
                                }
                              />
                              <span className="field-hint">
                                {en ? "Only for this path. It does not change the global concept page shared by other paths." : "Solo para esta ruta. No modifica la ficha del concepto, que comparten todas las demás."}
                              </span>
                            </label>
                            <label className="field is-inline">
                              <input
                                type="checkbox"
                                checked={item.required}
                                onChange={(event) =>
                                  patchConcept({ required: event.target.checked })
                                }
                              />
                              <span className="field-label">{en ? "Required" : "Imprescindible"}</span>
                            </label>
                            <button
                              className="button is-danger"
                              type="button"
                              onClick={() => removeConcept(block, conceptIndex)}
                            >
                              {en ? "Remove" : "Quitar"}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="action-row">
        <button className="button is-primary" type="submit" disabled={saving}>
          {saving ? (en ? "Submitting..." : "Enviando...") : (en ? "Create proposal" : "Crear propuesta")}
        </button>
      </div>
    </form>
  );
}
