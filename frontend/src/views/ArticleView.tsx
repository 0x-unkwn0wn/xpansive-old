/**
 * Vista articulo: un concepto vigente, con lo que lo respalda y lo que lo rodea.
 *
 * El orden de las secciones es una afirmacion sobre el modelo. Las CONEXIONES
 * van antes que el cuerpo porque un concepto aqui no es una pagina suelta: es un
 * nodo, y saber de que depende dice tanto como el texto. Las FUENTES no son
 * notas al pie: el principio 3 dice que nada se publica sin respaldo, asi que
 * tienen seccion propia. Y la HISTORIA se muestra siempre, porque el grafo esta
 * versionado y ocultarlo seria fingir que el contenido es definitivo.
 *
 * ## Lo DERIVADO y lo escrito
 *
 * La ficha mezcla dos clases de contenido y no las presenta igual. Lo escrito
 * —resumen, cuerpo, fuentes— lo firmo alguien y paso por revision. Lo derivado
 * —prerrequisitos, dependencias, afines, situacion en el mapa, mini-grafo— sale de
 * las aristas y se recalcula solo, asi que va en secciones desplegables, rotulado
 * como calculado, y **se pide aparte y falla en silencio**: si el analisis no
 * responde, el articulo se lee igual. Es un complemento, no parte de la ficha.
 *
 * Cada bloque derivado responde una pregunta distinta (ver ConceptDerived.tsx), y
 * el que coincidiria con otro no se pinta: el servidor manda esa decision en
 * `prerequisites.sameAsDependencies`.
 */
import { useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import type {
  AdjacentRelation,
  ConceptDetail,
  ConceptInsight,
  ConceptUsage,
  ConceptVersionEntry,
  GraphPerspective,
  LearningPathDetail,
  RelationSummary,
} from "../api/types.js";
import { Connection } from "../components/Connection.js";
import { ConceptConnections } from "../components/ConceptConnections.js";
import { ConceptDerived, ConceptSignals } from "../components/ConceptDerived.js";
import { ConceptNeighborhood } from "../components/ConceptNeighborhood.js";
import { hrefFor, type BlockContext } from "../router.js";
import { buildConceptSentence } from "../relationSemantics.js";
import type { RelationStyleMap } from "../relationStyle.js";
import { useI18n } from "../i18n.js";
import { learningStateStore, useLearningState } from "../learningStateStore.js";

interface Props {
  slug: string;
  /** De que bloque de que ruta se llego, si se llego desde una. */
  from?: BlockContext | undefined;
  styles: RelationStyleMap;
  /**
   * Hay sesion. Sin ella el articulo se lee entero — conexiones, fuentes,
   * historia — pero no aparece nada que proponga cambiarlo: ni reclasificar o
   * retirar una arista, ni editar, conectar o deprecar el concepto.
   */
  canEdit: boolean;
  canCorrectTranslation: boolean;
}

interface Loaded {
  concept: ConceptDetail;
  versions: ConceptVersionEntry[];
  /** Aristas que estuvieron publicadas y ya no lo estan. */
  retired: AdjacentRelation[];
}

/**
 * Adapta una arista del listado general a la forma que ve el articulo.
 *
 * `/relations` habla en terminos absolutos (origen y destino); el articulo habla
 * desde uno de los extremos. Convertirla aqui permite dibujarla con el MISMO
 * componente y el mismo trazo que una vigente: una conexion retirada no es otra
 * clase de cosa, es la misma que dejo de ser cierta.
 */
function asAdjacent(slug: string, relation: RelationSummary): AdjacentRelation {
  const outgoing = relation.source.slug === slug;
  const other = outgoing ? relation.target : relation.source;

  return {
    relationId: relation.id,
    direction: outgoing ? "outgoing" : "incoming",
    type: { code: relation.type.code, label: relation.type.label, inverseLabel: null },
    // El estado que importa aqui es el de la ARISTA, no el del otro concepto:
    // SHA-1 sigue vigente, lo que se retiro es que Git lo use.
    other: { ...other, status: "published" },
    status: relation.status,
  };
}

const STATE_LABEL: Record<string, string> = {
  published: "vigente",
  superseded: "superada",
  deprecated: "deprecada",
  draft: "borrador",
  in_review: "en revision",
  rejected: "rechazada",
};
const STATE_LABEL_EN: Record<string, string> = { published: "current", superseded: "superseded", deprecated: "deprecated", draft: "draft", in_review: "in review", rejected: "rejected" };
const ARTICLE_COPY = {
  es: { learningPath: "Ruta de aprendizaje", onePath: "Ruta que estudia este concepto", manyPaths: "Rutas que estudian este concepto", shared: "Este concepto es compartido entre áreas. Cada ruta aporta su enfoque; la ficha permanece igual para todas.", primary: "principal", support: "apoyo", optional: "opcional", openError: "No se pudo abrir", loading: "Cargando…", connections: "Conexiones", noConnections: "Este concepto todavía no está conectado con ningún otro.", reclassify: "reclasificar", withdraw: "retirar", retired: "Conexiones retiradas", retiredNote: "Fueron ciertas y dejaron de serlo. Permanecen en el grafo versionado y en el registro de eventos.", development: "Desarrollo", sources: "Fuentes", noSources: "Sin respaldo documental. El motor lo avisa al revisor en cada propuesta.", propose: "Proponer un cambio", edit: "Editar", connect: "Conectar con otro concepto", deprecate: "Deprecar", actionNote: "Ningún cambio entra directo: se abre una propuesta, el motor la valida y otra persona la revisa.", history: "Historia", correct: "Corregir nombre inglés", correctionPrompt: "Nombre correcto en inglés", equivalentTo: "Equivale a", explore: "Explorar el mapa", derivedNote: "Derivado del grafo, no escrito a mano.", translationState: { published: "", needs_review: "Traducción automática marcada para revisión: la comprobación automática encontró algo que no cuadra.", manual: "Contiene campos corregidos a mano. El traductor automático no los va a sobrescribir.", reviewed: "Traducción revisada por una persona. El traductor automático no la va a sobrescribir." } },
  en: { learningPath: "Learning path", onePath: "Learning path that covers this concept", manyPaths: "Learning paths that cover this concept", shared: "This concept is shared across areas. Each path provides its own perspective; the concept page remains the same.", primary: "primary", support: "support", optional: "optional", openError: "Could not open", loading: "Loading…", connections: "Connections", noConnections: "This concept is not connected to any other concept yet.", reclassify: "reclassify", withdraw: "withdraw", retired: "Retired connections", retiredNote: "These connections were once current and later retired. They remain in the versioned graph and event log.", development: "In depth", sources: "Sources", noSources: "No documentary evidence. The validation engine warns reviewers on every proposal.", propose: "Propose a change", edit: "Edit", connect: "Connect to another concept", deprecate: "Deprecate", actionNote: "Changes are never applied directly: a proposal is opened, validated by the engine, and reviewed by another person.", history: "History", correct: "Correct English name", correctionPrompt: "Correct English name", equivalentTo: "Equivalent to", explore: "Explore the map", derivedNote: "Derived from the graph, not written by hand.", translationState: { published: "", needs_review: "Machine translation flagged for review: an automated check found something that does not add up.", manual: "Contains hand-corrected fields. The automatic translator will not overwrite them.", reviewed: "Translation reviewed by a person. The automatic translator will not overwrite it." } },
} as const;
const ENGLISH_DOMAIN_NAMES: Record<string, string> = { algorithms: "Algorithms and data structures", backend: "Backend and web platforms", cloud: "Cloud and infrastructure", "computer-systems": "Computer architecture and systems", cs: "Computer science", "data-ai": "Data and artificial intelligence", "data-platforms": "Data platforms", db: "Databases", devops: "DevOps", distributed: "Distributed systems", "human-computing": "Interactive and physical computing", "programming-languages": "Languages and paradigms", "responsible-tech": "Responsible technology", sec: "Cybersecurity", software: "Software engineering", "web-mobile": "Web and mobile development" };

function formatDate(iso: string, locale: "es" | "en"): string {
  return new Date(iso).toLocaleDateString(locale === "en" ? "en-GB" : "es-ES", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Ordena aristas por tipo y direccion.
 *
 * Las vigentes ya no se pintan asi: van agrupadas por significado en
 * `ConceptConnections`. Esto queda para las RETIRADAS, que son pocas y no merecen
 * cinco titulos de grupo para tres filas.
 */
function sortConnections(relations: readonly AdjacentRelation[]): AdjacentRelation[] {
  return [...relations].sort((a, b) => {
    if (a.type.code !== b.type.code) return a.type.code.localeCompare(b.type.code);
    if (a.direction !== b.direction) return a.direction === "outgoing" ? -1 : 1;
    return a.other.name.localeCompare(b.other.name);
  });
}

/**
 * De donde venias: ruta › bloque › este concepto.
 *
 * Es lo unico que la ruta pinta dentro de una ficha, y no anade informacion
 * sobre el concepto — solo mantiene el contexto de navegacion. Los dos primeros
 * saltos vuelven a la ruta; el segundo, ademas, al bloque exacto.
 *
 * Se pide aparte y en silencio: si la ruta ya no existe o la peticion falla, el
 * articulo se lee igual. El hilo es un extra, no parte de la ficha.
 */
function RouteTrail({ from, conceptName }: { from: BlockContext; conceptName: string }) {
  const { locale } = useI18n();
  const [route, setRoute] = useState<LearningPathDetail | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRoute(null);

    api
      .route(from.routeSlug)
      .then((item) => {
        if (!cancelled) setRoute(item);
      })
      .catch(() => {
        if (!cancelled) setRoute(null);
      });

    return () => {
      cancelled = true;
    };
  }, [from.routeSlug]);

  const block = route?.blocks.find((item) => item.position === from.position);
  if (route === null || block === undefined) return null;

  return (
    <nav className="route-trail" aria-label={ARTICLE_COPY[locale].learningPath}>
      <a href={hrefFor({ view: "route", domain: from.domain, slug: route.slug })}>
        {route.title}
      </a>
      <span aria-hidden="true">›</span>
      <a
        href={hrefFor({
          view: "route",
          domain: from.domain,
          slug: route.slug,
          block: from.position,
        })}
      >
        {block.title}
      </a>
      <span aria-hidden="true">›</span>
      <span className="route-trail-here">{conceptName}</span>
    </nav>
  );
}

/**
 * Donde se estudia este concepto.
 *
 * **Es lo que sustituye a decir de que dominio es.** Hasta la 0014 la respuesta
 * venia de una columna y era una sola; ahora sale de las rutas que lo usan y
 * pueden ser varias, de areas distintas y con encuadres opuestos — que es
 * exactamente lo que antes obligaba a duplicar el concepto.
 *
 * Se agrupa por dominio porque esa es la pregunta que la gente trae ("¿esto es
 * de redes o de seguridad?") y la respuesta honesta suele ser "de las dos".
 */
function UsedIn({ usedIn }: { usedIn: readonly ConceptUsage[] }) {
  const { locale } = useI18n(); const copy = ARTICLE_COPY[locale];
  if (usedIn.length === 0) return null;

  const routeCount = new Set(usedIn.map((use) => use.route.id)).size;
  const byDomain = new Map<string, Map<string, ConceptUsage[]>>();
  for (const use of usedIn) {
    const routes = byDomain.get(use.domain.name) ?? new Map<string, ConceptUsage[]>();
    routes.set(use.route.id, [...(routes.get(use.route.id) ?? []), use]);
    byDomain.set(use.domain.name, routes);
  }

  return (
    <section className="section">
      <h2 className="section-heading">
        {routeCount === 1
          ? copy.onePath : copy.manyPaths} · {routeCount}
      </h2>
      {byDomain.size > 1 && (
        <p className="section-note">
          {copy.shared}
        </p>
      )}
      <ul className="used-in">
        {[...byDomain.entries()].map(([domainName, routes]) => (
          <li key={domainName}>
            <span className="used-in-domain">{locale === "en" ? (ENGLISH_DOMAIN_NAMES[[...routes.values()][0]?.[0]?.domain.code ?? ""] ?? domainName) : domainName}</span>
            <ul>
              {[...routes.entries()].map(([routeId, uses]) => {
                const route = uses[0]!;
                return (
                <li key={routeId}>
                  <a
                    href={hrefFor({
                      view: "route",
                      domain: route.domain.code,
                      slug: route.route.slug,
                    })}
                  >
                    {route.route.title}
                  </a>
                  <ul>
                    {uses.map((use) => (
                      <li key={use.block.id}>
                        <a
                          className="used-in-block"
                          href={hrefFor({
                            view: "route",
                            domain: use.domain.code,
                            slug: use.route.slug,
                            block: use.block.position,
                          })}
                        >
                          {use.block.title}
                        </a>
                        <span className={`used-in-role is-${use.role}`}>
                          {use.role === "primary" ? copy.primary : copy.support}
                        </span>
                        {!use.required && <span className="used-in-optional">{copy.optional}</span>}
                        {use.context !== "" && (
                          <p className="used-in-context">{use.context}</p>
                        )}
                      </li>
                    ))}
                  </ul>
                </li>
                );
              })}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ArticleView({ slug, from, styles, canEdit, canCorrectTranslation }: Props) {
  useLearningState();
  const { locale } = useI18n(); const copy = ARTICLE_COPY[locale];
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [insight, setInsight] = useState<ConceptInsight | null>(null);
  const [perspective, setPerspective] = useState<GraphPerspective>("all");

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);

    Promise.all([
      api.concept(slug),
      canEdit ? api.conceptVersions(slug) : Promise.resolve([]),
      // El detalle del concepto solo trae las aristas vigentes. Las retiradas se
      // piden aparte, y no hizo falta tocar el backend: /relations ya filtra por
      // concepto y por estado.
      api.relations({ concept: slug, status: "deprecated" }),
    ])
      .then(([concept, versions, retired]) => {
        if (cancelled) return;
        setData({
          concept,
          versions,
          retired: retired.items.map((relation) => asAdjacent(slug, relation)),
        });
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(asApiError(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [slug, canEdit]);

  /*
   * El analisis va en su propia peticion y su propio estado, y no en el Promise.all
   * de arriba, por dos razones que apuntan a lo mismo:
   *
   *  1. **Si falla, el articulo se lee igual.** Es un complemento derivado, no parte
   *     de la ficha. Un fallo aqui no puede llevarse por delante el contenido que si
   *     escribio alguien — es el mismo criterio que la miga de pan de la ruta.
   *  2. Cambiar de perspectiva vuelve a pedirlo, y no tiene sentido volver a pedir
   *     el concepto entero para redibujar un mini-grafo.
   *
   * El insight anterior se conserva mientras llega el nuevo: sin eso, tocar una
   * perspectiva haria desaparecer media pagina durante la ida y vuelta.
   */
  useEffect(() => {
    let cancelled = false;
    api
      .conceptInsight(slug, perspective)
      .then((item) => {
        if (!cancelled) setInsight(item);
      })
      .catch(() => {
        if (!cancelled) setInsight(null);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, perspective]);

  useEffect(() => {
    if (data?.concept.translationFallback !== true || data.concept.translationStatus === "needs_review") return;
    const timer = window.setInterval(() => {
      api.concept(slug).then((concept) => {
        setData((current) => current === null ? current : { ...current, concept });
      }).catch(() => { /* el fallback sigue siendo legible */ });
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [slug, data?.concept.translationFallback, data?.concept.translationStatus]);

  if (error !== null) {
    return <ErrorNotice title={`${copy.openError} /conceptos/${slug}`} cause={error} />;
  }

  if (data === null) return <p className="loading">{copy.loading}</p>;

  const { concept, versions, retired } = data;
  const retiredConnections = sortConnections(retired);
  // La frase se compone en el cliente y no en el servidor porque es TEXTO: sus
  // plantillas viven donde vive el resto del idioma de la interfaz.
  const sentence = buildConceptSentence(concept.name, concept.relations, styles, locale);

  return (
    <article className="article">
      {concept.translationFallback && (
        <p className="translation-pending" role="status">
          {concept.translationStatus === "needs_review"
            ? "The English translation was withheld because it needs review. Showing the Spanish original."
            : "The English translation is not available yet. Showing the Spanish original temporarily."}
        </p>
      )}
      {/*
        Estado de la traduccion. Solo aparece en un locale traducido y solo
        cuando dice algo: una traduccion generada y limpia no necesita cartel.
        Lo que si merece decirse es que una correccion humana no la va a pisar el
        worker — sin eso, quien corrige no sabe si su trabajo sobrevive.
      */}
      {canEdit && locale === "en" && !concept.translationFallback && concept.translationStatus !== undefined && concept.translationStatus !== "published" && (
        <p className={`translation-state is-${concept.translationStatus.replace("_", "-")}`} role="status">
          {copy.translationState[concept.translationStatus]}
        </p>
      )}
      {from !== undefined && <RouteTrail from={from} conceptName={concept.name} />}

      <div className="article-meta">
        {/*
          El slug, a secas. Antes se leia "/cs/tcp", que era la URL y tambien una
          afirmacion: que TCP era de informatica. Ya no lo es de nadie.
        */}
        <span className="article-slug">/{concept.slug}</span>
        <span>
          v{concept.versionNum} · <span className={`state state-${concept.status}`}>
            {(locale === "en" ? STATE_LABEL_EN : STATE_LABEL)[concept.status] ?? concept.status}
          </span>
        </span>
      </div>

      <h1 className="article-title">{concept.name}</h1>

      {/*
        Alias y equivalencias juntos, y arriba: los dos responden "como se llama
        esto tambien". La diferencia es que un alias es otro nombre del MISMO
        registro y una equivalencia es otra ficha que un editor firmo como
        practicamente lo mismo. Por eso las equivalencias no se repiten luego entre
        las conexiones: alli serian una relacion mas, y aqui son identidad.
      */}
      {(concept.aliases.length > 0 || (insight !== null && insight.equivalents.length > 0)) && (
        <p className="article-aliases">
          {concept.aliases.map((alias) => (
            <span key={alias}>{alias}</span>
          ))}
          {insight?.equivalents.map((other) => (
            <a className="article-equivalent" key={other.id} href={hrefFor({ view: "article", slug: other.slug })}>
              {copy.equivalentTo} {other.name}
            </a>
          ))}
        </p>
      )}

      {concept.summary !== null && <p className="article-summary">{concept.summary}</p>}

      <section className="section personal-learning" aria-labelledby="personal-learning-title">
        <h2 className="section-heading" id="personal-learning-title">{locale === "en" ? "My status for this concept" : "Mi estado en este concepto"}</h2>
        <p className="section-note">{locale === "en" ? "Private to this browser. It does not edit the published concept or require an account." : "Privado en este navegador. No edita el concepto publicado ni requiere cuenta."}</p>
        <div className="action-row">
          <button className={`button${learningStateStore.getConceptState(concept.id) === "learning" ? " is-primary" : ""}`} type="button" onClick={() => learningStateStore.setConceptState(concept.id, "learning")}>{locale === "en" ? "Status: learning" : "Estado: en aprendizaje"}</button>
          <button className={`button${learningStateStore.getConceptState(concept.id) === "understood" ? " is-primary" : ""}`} type="button" onClick={() => learningStateStore.setConceptState(concept.id, "understood")}>{locale === "en" ? "Status: understood" : "Estado: entendido"}</button>
          <button className="button is-quiet" type="button" onClick={() => learningStateStore.clearConceptState(concept.id)}>{locale === "en" ? "Reset" : "Restablecer"}</button>
        </div>
      </section>

      {/*
        La tira de situacion va antes de las conexiones porque contesta la pregunta
        con la que llega el lector —"¿donde encaja esto y cuanto importa?"— en una
        linea. Desaparece entera si el analisis no responde.
      */}
      {insight !== null && <ConceptSignals insight={insight} />}

      <section className="section">
        <h2 className="section-heading">
          {copy.connections} {concept.relations.length > 0 && `· ${concept.relations.length}`}
        </h2>
        {concept.relations.length === 0 ? (
          <p className="empty">
            {copy.noConnections}
          </p>
        ) : (
          <>
            {/*
              La frase dice en prosa lo que la lista dice en columnas: "Docker se
              ejecuta sobre Kernel y utiliza Namespaces y cgroups". Es una plantilla
              determinista sobre las mismas aristas — mismo grafo, misma frase — y
              existe para quien prefiere leer antes que escanear.
            */}
            {sentence !== null && <p className="concept-sentence">{sentence}</p>}
            <ConceptConnections
              slug={slug}
              relations={concept.relations}
              styles={styles}
              canEdit={canEdit}
              actionLabels={{ reclassify: copy.reclassify, withdraw: copy.withdraw }}
            />
          </>
        )}
      </section>

      {insight !== null && <ConceptDerived insight={insight} styles={styles} />}

      {insight !== null && (
        <section className="section">
          <h2 className="section-heading">{copy.explore}</h2>
          <p className="section-note">{copy.derivedNote}</p>
          <ConceptNeighborhood
            centerSlug={concept.slug}
            centerName={concept.name}
            view={insight.neighborhood}
            styles={styles}
            perspective={perspective}
            onPerspectiveChange={setPerspective}
          />
        </section>
      )}

      {/*
        Seccion aparte, no mezcladas con las vigentes. "Conexiones" afirma lo que
        es cierto AHORA, y meter ahi lo retirado obligaria a leer el estado antes
        de entender la frase — ademas de que el articulo dejaria de coincidir con
        el mapa, que solo dibuja aristas publicadas.

        Pero tampoco solo en la historia: un articulo sin rastro de sus aristas
        retiradas sugiere que nunca las tuvo. "Esto dejo de ser cierto" es una
        afirmacion por derecho propio, y a veces la mas informativa de la pagina.
      */}
      {retiredConnections.length > 0 && (
        <section className="section">
          <h2 className="section-heading">
            {copy.retired} · {retiredConnections.length}
          </h2>
          <p className="section-note">
            {copy.retiredNote}
          </p>
          <div className="connections is-retired">
            {retiredConnections.map((relation) => (
              <Connection key={relation.relationId} relation={relation} styles={styles} />
            ))}
          </div>
        </section>
      )}

      <UsedIn usedIn={concept.usedIn} />

      {concept.body !== null && concept.body.trim() !== "" && (
        <section className="section">
          <h2 className="section-heading">{copy.development}</h2>
          <div className="prose">
            {concept.body.split(/\n\s*\n/).map((paragraph, index) => (
              <p key={index}>{renderInlineCode(paragraph)}</p>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <h2 className="section-heading">
          {copy.sources} {concept.sources.length > 0 && `· ${concept.sources.length}`}
        </h2>
        {concept.sources.length === 0 ? (
          <p className="empty">
            {copy.noSources}
          </p>
        ) : (
          <ul className="sources">
            {concept.sources.map((source) => (
              <li className="source" key={source.id}>
                <span className="source-type">{source.sourceType.replace("_", " ")}</span>
                <span>
                  {source.url !== null ? (
                    <a
                      className="source-title"
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {source.title}
                    </a>
                  ) : (
                    <span className="source-title">{source.title}</span>
                  )}
                  {source.citation !== null && (
                    <span className="source-citation">{source.citation}</span>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/*
        La seccion entera desaparece sin sesion, botones y explicacion incluidos.
        Aqui no aplica la regla de «decir por que no se puede» del detalle de una
        propuesta: alli el usuario tiene cuenta y le falta un permiso concreto
        que merece explicarse, y aqui simplemente esta leyendo. Un cartel de
        «entra para editar» en cada articulo seria ruido para quien vino a leer.
      */}
      {canEdit && (
        <section className="section">
          <h2 className="section-heading">{copy.propose}</h2>
          <div className="action-row">
            {locale === "en" && canCorrectTranslation && <button className="button" type="button" onClick={() => {
              const name = window.prompt(copy.correctionPrompt, concept.name)?.trim();
              if (!name || name === concept.name) return;
              void api.correctConceptTranslation(slug, "en", name).then(() => {
                setData((current) => current === null ? current : { ...current, concept: { ...current.concept, name } });
              }).catch((cause: unknown) => window.alert(asApiError(cause).message));
            }}>{copy.correct}</button>}
            <a className="button" href={hrefFor({ view: "propose", kind: "edit_concept", slug })}>
              {copy.edit}
            </a>
            <a
              className="button"
              href={hrefFor({ view: "propose", kind: "create_relation", slug })}
            >
              {copy.connect}
            </a>
            <a
              className="button is-danger"
              href={hrefFor({ view: "propose", kind: "deprecate_concept", slug })}
            >
              {copy.deprecate}
            </a>
          </div>
          <p className="action-note">
            {copy.actionNote}
          </p>
        </section>
      )}

      {canEdit && (
        <section className="section">
          <h2 className="section-heading">{copy.history} · {concept.versionCount}</h2>
          <ul className="history">
            {versions.map((version) => (
              <li key={version.versionId}>
                <span className="version-num">v{version.versionNum}</span>
                <span className="version-date">{formatDate(version.createdAt, locale)}</span>
                <span>{version.createdBy.username}</span>
                <span className={`state state-${version.status}`}>
                  {(locale === "en" ? STATE_LABEL_EN : STATE_LABEL)[version.status] ?? version.status}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </article>
  );
}

/** Marca `codigo` entre acentos graves, que es como esta escrito el seed. */
function renderInlineCode(text: string): React.ReactNode[] {
  return text.split(/(`[^`]+`)/).map((chunk, index) =>
    chunk.startsWith("`") && chunk.endsWith("`") && chunk.length > 2 ? (
      <code key={index}>{chunk.slice(1, -1)}</code>
    ) : (
      <span key={index}>{chunk}</span>
    ),
  );
}
