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
  uid: string;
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
type Proficiency = "awareness" | "understanding" | "application" | "mastery";
interface DraftObjective { uid: string; code: string; title: string; description: string; conceptIds: string[] }
interface DraftAlternative { pathId: string; relationship: "substitutable" | "complementary"; goalCodes: string[]; rationale: string }
interface DraftEdge { uid: string; sourceUid: string; targetUid: string; kind: "sequence" | "prerequisite" | "alternative"; required: boolean; label: string }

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
  const [prerequisiteConcepts, setPrerequisiteConcepts] = useState<Array<{ conceptId: string; required: boolean }>>([]);
  const [outcomes, setOutcomes] = useState<Array<{ conceptId: string; proficiency: Proficiency }>>([]);
  const [objectives, setObjectives] = useState<DraftObjective[]>([]);
  const [selection, setSelection] = useState({ priority: 100, goalCodes: [] as string[] });
  const [alternatives, setAlternatives] = useState<DraftAlternative[]>([]);
  const [edges, setEdges] = useState<DraftEdge[]>([]);
  const [advancedStructure, setAdvancedStructure] = useState(false);
  const [goals, setGoals] = useState<Array<{ code: string; labelEs: string; labelEn: string }>>([]);
  const [suggestions, setSuggestions] = useState<Awaited<ReturnType<typeof api.pedagogySuggestions>> | null>(null);
  const [suggesting, setSuggesting] = useState(false);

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
      api.pedagogyGoals(),
    ])
      .then(([conceptPage, loadedRoute, loadedGoals]) => {
        if (cancelled) return;
        setConcepts(conceptPage.items);
        setRoute(loadedRoute);
        setGoals(loadedGoals);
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
                uid: item.id,
                conceptId: item.concept.id,
                role: item.role,
                context: item.context,
                required: item.required,
              })),
              conceptToAdd: "",
            })),
          );
          setPrerequisiteConcepts(loadedRoute.prerequisiteConcepts.map((item) => ({ conceptId: item.id, required: item.required })));
          setOutcomes(loadedRoute.outcomes.map((item) => ({ conceptId: item.id, proficiency: item.proficiency })));
          setObjectives(loadedRoute.objectives.map((item) => ({ uid: item.id, code: item.code, title: item.title, description: item.description, conceptIds: item.concepts.map((concept) => concept.id) })));
          setSelection(loadedRoute.selection);
          setAlternatives(loadedRoute.alternatives.map((item) => ({ pathId: item.pathId, relationship: item.relationship, goalCodes: item.goalCodes, rationale: item.rationale })));
          const loadedEdges = loadedRoute.edges ?? [];
          setEdges(loadedEdges.map((edge) => ({ uid: edge.id, sourceUid: edge.sourceItemId, targetUid: edge.targetItemId, kind: edge.kind, required: edge.required, label: edge.label })));
          setAdvancedStructure(loadedEdges.length > 0);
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
        { uid: crypto.randomUUID(), conceptId: block.conceptToAdd, role: "primary", context: "", required: true },
      ],
      conceptToAdd: "",
    });
  }

  function removeConcept(block: DraftBlock, conceptIndex: number): void {
    const removed = block.concepts[conceptIndex];
    if (removed !== undefined) setEdges((current) => current.filter((edge) => edge.sourceUid !== removed.uid && edge.targetUid !== removed.uid));
    updateBlock(block.uid, {
      concepts: block.concepts.filter((_, index) => index !== conceptIndex),
    });
  }

  const routeConcepts = useMemo(() => [...new Set(blocks.flatMap((block) => block.concepts.map((item) => item.conceptId)))], [blocks]);
  async function calculateSuggestions(): Promise<void> {
    setSuggesting(true); setSaveError("");
    try { setSuggestions(await api.pedagogySuggestions(blocks.flatMap((block) => block.concepts))); }
    catch (cause) { setSaveError(describeError(cause)); }
    finally { setSuggesting(false); }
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
          prerequisiteConcepts,
          objectives: objectives.map(({ uid: _, ...item }) => item),
          outcomes,
          selection,
          alternatives,
          status: form.status,
          blocks: blocks.map((block, index) => ({
          position: index + 1,
          title: block.title,
          intro: block.intro,
          concepts: block.concepts.map(({ uid: _uid, ...concept }) => concept),
          })),
          edges: edges.map((edge) => {
            const locate = (uid: string) => {
              const blockIndex = blocks.findIndex((block) => block.concepts.some((item) => item.uid === uid));
              const itemIndex = blocks[blockIndex]?.concepts.findIndex((item) => item.uid === uid) ?? -1;
              return { block: blockIndex + 1, item: itemIndex + 1 };
            };
            return { source: locate(edge.sourceUid), target: locate(edge.targetUid), kind: edge.kind, required: edge.required, label: edge.label };
          }),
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

      <section className="section pedagogy-editor">
        <div className="page-heading"><div><h2 className="section-heading">{en ? "Pedagogical design" : "Diseño pedagógico"}</h2><p className="field-hint">{en ? "Suggestions come only from explicit graph and route data. Accepting them edits this draft; it never publishes them." : "Las sugerencias proceden sólo del grafo y las rutas explícitas. Aceptarlas modifica este borrador; nunca las publica."}</p></div><button type="button" className="button" disabled={suggesting || routeConcepts.length === 0} onClick={() => void calculateSuggestions()}>{suggesting ? (en ? "Calculating…" : "Calculando…") : (en ? "Calculate suggestions" : "Calcular sugerencias")}</button></div>

        <h3>{en ? "Structured prerequisites" : "Prerrequisitos estructurados"}</h3>
        <div className="route-add-row"><select id="pedagogy-prerequisite"><option value="">{en ? "Select concept" : "Selecciona concepto"}</option>{concepts.filter((item) => !routeConcepts.includes(item.id) && !prerequisiteConcepts.some((p) => p.conceptId === item.id)).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><button type="button" className="button" onClick={() => { const select = document.querySelector<HTMLSelectElement>("#pedagogy-prerequisite"); if (select?.value) { setPrerequisiteConcepts((current) => [...current, { conceptId: select.value, required: true }]); select.value = ""; } }}>{en ? "Add" : "Añadir"}</button></div>
        <ul className="pedagogy-list">{prerequisiteConcepts.map((item) => <li key={item.conceptId}><strong>{byId.get(item.conceptId)?.name ?? item.conceptId}</strong><select value={item.required ? "required" : "recommended"} onChange={(event) => setPrerequisiteConcepts((current) => current.map((p) => p.conceptId === item.conceptId ? { ...p, required: event.target.value === "required" } : p))}><option value="required">{en ? "Required" : "Obligatorio"}</option><option value="recommended">{en ? "Recommended" : "Recomendado"}</option></select><button type="button" className="button is-danger" onClick={() => setPrerequisiteConcepts((current) => current.filter((p) => p.conceptId !== item.conceptId))}>{en ? "Remove" : "Quitar"}</button></li>)}</ul>

        <h3>{en ? "Outcomes by concept" : "Resultados por concepto"}</h3>
        <div className="pedagogy-grid">{routeConcepts.map((conceptId) => { const outcome = outcomes.find((item) => item.conceptId === conceptId); return <label className="field" key={conceptId}><span className="field-label">{byId.get(conceptId)?.name ?? conceptId}</span><select value={outcome?.proficiency ?? ""} onChange={(event) => setOutcomes((current) => { const rest = current.filter((item) => item.conceptId !== conceptId); return event.target.value === "" ? rest : [...rest, { conceptId, proficiency: event.target.value as Proficiency }]; })}><option value="">{en ? "Not declared" : "Sin declarar"}</option><option value="awareness">awareness</option><option value="understanding">understanding</option><option value="application">application</option><option value="mastery">mastery</option></select></label>; })}</div>

        <div className="page-heading"><h3>{en ? "Learning objectives" : "Objetivos de aprendizaje"}</h3><button type="button" className="button" onClick={() => setObjectives((current) => [...current, { uid: crypto.randomUUID(), code: "", title: "", description: "", conceptIds: [] }])}>{en ? "Add objective" : "Añadir objetivo"}</button></div>
        <ol className="pedagogy-objectives">{objectives.map((objective) => <li key={objective.uid}><div className="pedagogy-grid"><label className="field"><span className="field-label">Código</span><input value={objective.code} onChange={(event) => setObjectives((current) => current.map((item) => item.uid === objective.uid ? { ...item, code: slugify(event.target.value) } : item))} required /></label><label className="field"><span className="field-label">{en ? "Title" : "Título"}</span><input value={objective.title} onChange={(event) => setObjectives((current) => current.map((item) => item.uid === objective.uid ? { ...item, title: event.target.value } : item))} required /></label></div><label className="field"><span className="field-label">{en ? "Description" : "Descripción"}</span><textarea value={objective.description} onChange={(event) => setObjectives((current) => current.map((item) => item.uid === objective.uid ? { ...item, description: event.target.value } : item))} /></label><div className="pedagogy-checks">{routeConcepts.map((conceptId) => <label key={conceptId}><input type="checkbox" checked={objective.conceptIds.includes(conceptId)} onChange={(event) => setObjectives((current) => current.map((item) => item.uid === objective.uid ? { ...item, conceptIds: event.target.checked ? [...item.conceptIds, conceptId] : item.conceptIds.filter((id) => id !== conceptId) } : item))} /> {byId.get(conceptId)?.name}</label>)}</div><button type="button" className="button is-danger" onClick={() => setObjectives((current) => current.filter((item) => item.uid !== objective.uid))}>{en ? "Remove objective" : "Quitar objetivo"}</button></li>)}</ol>

        <h3>{en ? "Selection criteria" : "Criterios de selección"}</h3>
        <label className="field"><span className="field-label">{en ? "Editorial priority" : "Prioridad editorial"}</span><select value={selection.priority} onChange={(event) => setSelection((current) => ({ ...current, priority: Number(event.target.value) }))}><option value="25">{en ? "Preferred" : "Preferente"}</option><option value="100">{en ? "Normal" : "Normal"}</option><option value="200">{en ? "Secondary" : "Secundaria"}</option></select></label>
        <div className="pedagogy-checks">{goals.map((goal) => <label key={goal.code}><input type="checkbox" checked={selection.goalCodes.includes(goal.code)} onChange={(event) => setSelection((current) => ({ ...current, goalCodes: event.target.checked ? [...current.goalCodes, goal.code] : current.goalCodes.filter((code) => code !== goal.code) }))} /> {en ? goal.labelEn : goal.labelEs}</label>)}</div>

        {suggestions !== null && <div className="pedagogy-suggestions"><h3>{en ? "Justified suggestions" : "Sugerencias justificadas"}</h3>{suggestions.prerequisiteConcepts.map((item) => <div key={item.conceptId} className="suggestion-card"><strong>{item.name}</strong><span>{item.sources.join(" · ")}</span><button type="button" className="button" disabled={prerequisiteConcepts.some((p) => p.conceptId === item.conceptId)} onClick={() => setPrerequisiteConcepts((current) => [...current, { conceptId: item.conceptId, required: item.required }])}>{en ? "Accept" : "Aceptar"}</button></div>)}<button type="button" className="button" onClick={() => setOutcomes(suggestions.outcomes.map((item) => ({ conceptId: item.conceptId, proficiency: item.proficiency })))}>{en ? "Apply suggested outcome levels" : "Aplicar niveles sugeridos"}</button>{suggestions.alternativeCandidates.map((item) => <div key={item.pathId} className="suggestion-card"><strong>{item.title}</strong><span>{item.sharedOutcomes} {en ? "shared explicit outcomes" : "resultados explícitos compartidos"}. {en ? "This is a candidate, not inferred equivalence." : "Es candidata; no se infiere equivalencia."}</span><button type="button" className="button" disabled={alternatives.some((a) => a.pathId === item.pathId)} onClick={() => setAlternatives((current) => [...current, { pathId: item.pathId, relationship: "complementary", goalCodes: [], rationale: "" }])}>{en ? "Review as alternative" : "Revisar como alternativa"}</button></div>)}</div>}

        <h3>{en ? "Declared alternatives" : "Alternativas declaradas"}</h3>
        <ul className="pedagogy-list">{alternatives.map((item) => <li key={item.pathId}><strong>{suggestions?.alternativeCandidates.find((candidate) => candidate.pathId === item.pathId)?.title ?? route?.alternatives.find((candidate) => candidate.pathId === item.pathId)?.title ?? item.pathId}</strong><select value={item.relationship} onChange={(event) => setAlternatives((current) => current.map((alternative) => alternative.pathId === item.pathId ? { ...alternative, relationship: event.target.value as DraftAlternative["relationship"] } : alternative))}><option value="substitutable">{en ? "Substitutable" : "Sustituible"}</option><option value="complementary">{en ? "Complementary" : "Complementaria"}</option></select><textarea required placeholder={en ? "Editorial rationale" : "Justificación editorial"} value={item.rationale} onChange={(event) => setAlternatives((current) => current.map((alternative) => alternative.pathId === item.pathId ? { ...alternative, rationale: event.target.value } : alternative))} /><button type="button" className="button is-danger" onClick={() => setAlternatives((current) => current.filter((alternative) => alternative.pathId !== item.pathId))}>{en ? "Remove" : "Quitar"}</button></li>)}</ul>
      </section>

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

      <section className="route-editor-section" aria-labelledby="route-edges-title">
        <h2 id="route-edges-title">{en ? "Advanced path structure" : "Estructura avanzada de la ruta"}</h2>
        <p className="section-note">{en ? "Keep this disabled for a simple linear path. Enable it only for prerequisites, branches, convergence or alternatives." : "Déjalo desactivado para una ruta lineal sencilla. Actívalo solo para prerrequisitos, bifurcaciones, convergencias o alternativas."}</p>
        <label className="field is-inline"><input type="checkbox" checked={advancedStructure} onChange={(event) => { setAdvancedStructure(event.target.checked); if (!event.target.checked) setEdges([]); }} /><span className="field-label">{en ? "Define explicit connections" : "Definir conexiones explícitas"}</span></label>
        {advancedStructure && (() => {
          const occurrences = blocks.flatMap((block, blockIndex) => block.concepts.map((item, itemIndex) => ({ uid: item.uid, label: `${blockIndex + 1}.${itemIndex + 1} ${byId.get(item.conceptId)?.name ?? item.conceptId}` })));
          return <div className="route-edge-editor">
            {edges.length === 0 && <p className="empty-state">{en ? "No explicit connections. The visible order remains the recommendation." : "No hay conexiones explícitas. El orden visible sigue siendo la recomendación."}</p>}
            {edges.map((edge) => <div className="admin-form" key={edge.uid}>
              <label className="field"><span className="field-label">{en ? "From" : "Desde"}</span><select value={edge.sourceUid} onChange={(e) => setEdges((current) => current.map((item) => item.uid === edge.uid ? { ...item, sourceUid: e.target.value } : item))}>{occurrences.map((item) => <option key={item.uid} value={item.uid}>{item.label}</option>)}</select></label>
              <label className="field"><span className="field-label">{en ? "Connection" : "Conexión"}</span><select value={edge.kind} onChange={(e) => setEdges((current) => current.map((item) => item.uid === edge.uid ? { ...item, kind: e.target.value as DraftEdge["kind"] } : item))}><option value="sequence">{en ? "Recommended sequence" : "Secuencia recomendada"}</option><option value="prerequisite">{en ? "Prerequisite" : "Prerrequisito"}</option><option value="alternative">{en ? "Alternative path" : "Camino alternativo"}</option></select></label>
              <label className="field"><span className="field-label">{en ? "To" : "Hasta"}</span><select value={edge.targetUid} onChange={(e) => setEdges((current) => current.map((item) => item.uid === edge.uid ? { ...item, targetUid: e.target.value } : item))}>{occurrences.map((item) => <option key={item.uid} value={item.uid}>{item.label}</option>)}</select></label>
              <label className="field"><span className="field-label">{en ? "Label (optional)" : "Etiqueta (opcional)"}</span><input maxLength={240} value={edge.label} onChange={(e) => setEdges((current) => current.map((item) => item.uid === edge.uid ? { ...item, label: e.target.value } : item))} /></label>
              <label className="field is-inline"><input type="checkbox" checked={edge.required} onChange={(e) => setEdges((current) => current.map((item) => item.uid === edge.uid ? { ...item, required: e.target.checked } : item))} /><span className="field-label">{en ? "Required" : "Obligatoria"}</span></label>
              <button type="button" className="button is-danger" onClick={() => setEdges((current) => current.filter((item) => item.uid !== edge.uid))}>{en ? "Remove connection" : "Quitar conexión"}</button>
            </div>)}
            <button type="button" className="button" disabled={occurrences.length < 2} onClick={() => setEdges((current) => [...current, { uid: crypto.randomUUID(), sourceUid: occurrences[0]!.uid, targetUid: occurrences[1]!.uid, kind: "sequence", required: true, label: "" }])}>{en ? "Add connection" : "Añadir conexión"}</button>
          </div>;
        })()}
      </section>

      <div className="action-row">
        <button className="button is-primary" type="submit" disabled={saving}>
          {saving ? (en ? "Submitting..." : "Enviando...") : (en ? "Create proposal" : "Crear propuesta")}
        </button>
      </div>
    </form>
  );
}
