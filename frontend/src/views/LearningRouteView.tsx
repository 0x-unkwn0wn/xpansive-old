/**
 * Una ruta guia el recorrido por el grafo. No explica los conceptos: prepara al
 * lector para abrirlos en el orden editorial elegido.
 *
 * **Los conceptos que enlaza no son suyos.** Desde la 0014 el mismo TCP aparece
 * en las rutas de todas las areas que lo estudien, y lo unico que esta ruta
 * decide sobre el es el orden, el rol y una linea de `context`. Por eso ese
 * contexto se pinta aqui y no en la ficha: alli seria una afirmacion sobre el
 * concepto, y aqui es lo que es — el encuadre de esta leccion.
 */
import { useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import type {
  LearningPathBlock,
  LearningPathBlockConcept,
  LearningPathDetail,
  RouteInsight,
} from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { RouteDerived } from "../components/RouteDerived.js";
import { hrefFor } from "../router.js";
import { useI18n } from "../i18n.js";
import { learningStateStore, useLearningState } from "../learningStateStore.js";

interface Props {
  domain: string;
  slug: string;
  /** Bloque al que volver, cuando se llega desde la ficha de un concepto. */
  block?: number | undefined;
  canAdmin: boolean;
}

const DIFFICULTY = { beginner: "Inicial", intermediate: "Intermedio", advanced: "Avanzado" } as const;

function duration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}

function BlockConcepts({
  label,
  items,
  domain,
  routeSlug,
  position,
}: {
  label: string;
  items: LearningPathBlockConcept[];
  domain: string;
  routeSlug: string;
  position: number;
}) {
  const { locale } = useI18n();
  const localLearning = useLearningState();
  if (items.length === 0) return null;
  return (
    <div className="block-concepts">
      <span className="block-label">{label}</span>
      <div>
        {items.map((item) => (
          <a
            key={item.id}
            className={item.required ? undefined : "is-optional"}
            href={hrefFor({
              view: "article",
              slug: item.concept.slug,
              // El hilo lleva el dominio porque la ruta si tiene uno: es lo que
              // permite volver desde una ficha compartida a ESTA ruta.
              from: { domain, routeSlug, position },
            })}
          >
            <strong>{item.concept.name}</strong>
            {item.concept.type !== null && <span>{item.concept.type.label}</span>}
            {!item.required && <span className="block-optional">{locale === "en" ? "optional" : "opcional"}</span>}
            {/*
              Por que este concepto en esta ruta. Es lo unico del enlace que
              pertenece a la ruta: la ficha es la misma para todas.
            */}
            {item.context !== "" && <span className="block-context">{item.context}</span>}
            {localLearning.concepts[item.concept.id] !== undefined && <span className={`route-concept-state is-${localLearning.concepts[item.concept.id]}`}>{localLearning.concepts[item.concept.id] === "understood" ? (locale === "en" ? "Understood" : "Entendido") : (locale === "en" ? "Learning" : "En aprendizaje")}</span>}
          </a>
        ))}
      </div>
    </div>
  );
}

function Block({
  block,
  domain,
  routeSlug,
}: {
  block: LearningPathBlock;
  domain: string;
  routeSlug: string;
}) {
  const { locale } = useI18n(); const en = locale === "en";
  const primary = block.concepts.filter((item) => item.role === "primary");
  const support = block.concepts.filter((item) => item.role === "support");

  return (
    <li className="route-block" id={`bloque-${block.position}`}>
      <div className="route-block-heading">
        <span className="route-step-number">{block.position}</span>
        <h2>{block.title}</h2>
      </div>

      {block.intro !== "" && <p className="block-intro">{block.intro}</p>}

      <BlockConcepts
        label={en ? (primary.length === 1 ? "Primary concept" : "Primary concepts") : (primary.length === 1 ? "Concepto principal" : "Conceptos principales")}
        items={primary}
        domain={domain}
        routeSlug={routeSlug}
        position={block.position}
      />
      <BlockConcepts
        label={en ? "Support" : "Apoyo"}
        items={support}
        domain={domain}
        routeSlug={routeSlug}
        position={block.position}
      />
    </li>
  );
}

export function LearningRouteView({ domain, slug, block, canAdmin }: Props) {
  const { locale } = useI18n(); const en = locale === "en";
  const localLearning = useLearningState();
  const [route, setRoute] = useState<LearningPathDetail | null>(null);
  const [insight, setInsight] = useState<RouteInsight | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRoute(null);
    setError(null);

    api
      .route(slug)
      .then((item) => {
        if (!cancelled) setRoute(item);
      })
      .catch((cause: unknown) => {
        if (!cancelled) setError(asApiError(cause));
      });

    return () => {
      cancelled = true;
    };
  }, [slug]);

  /*
   * El analisis va aparte y falla en silencio, igual que en la ficha: la ruta la
   * escribio una persona y tiene que leerse aunque el grafo no conteste.
   */
  useEffect(() => {
    let cancelled = false;
    setInsight(null);
    api
      .routeInsight(slug)
      .then((item) => {
        if (!cancelled) setInsight(item);
      })
      .catch(() => {
        if (!cancelled) setInsight(null);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  useEffect(() => {
    if (route?.translationFallback !== true) return;
    const timer = window.setInterval(() => {
      api.route(slug).then(setRoute).catch(() => { /* conserva el original */ });
    }, 15_000);
    return () => window.clearInterval(timer);
  }, [slug, route?.translationFallback]);

  useEffect(() => {
    if (route === null || block === undefined) return;
    document.getElementById(`bloque-${block}`)?.scrollIntoView({ block: "start" });
  }, [route, block]);

  if (error !== null) return <ErrorNotice title={en ? `Could not open path ${slug}` : `No se pudo abrir la ruta ${slug}`} cause={error} />;
  if (route === null) return <p className="loading">{en ? "Loading..." : "Cargando..."}</p>;
  const requiredConceptIds = [...new Set(route.blocks.flatMap((item) => item.concepts.filter((concept) => concept.required).map((concept) => concept.concept.id)))];
  const completedConcepts = requiredConceptIds.filter((id) => localLearning.concepts[id] === "understood").length;
  const routeProgress = requiredConceptIds.length === 0 ? 0 : Math.round(completedConcepts / requiredConceptIds.length * 100);
  const tracked = learningStateStore.isRouteTracked(route.id);

  return (
    <article className="article route-detail">
      {route.translationFallback && <p className="translation-pending" role="status">The English translation is not available yet. Showing the Spanish original temporarily.</p>}
      <div className="article-meta">
        <span className="article-slug">/{domain}/rutas/{route.slug}</span>
        <span>{route.totalBlocks} {en ? "blocks" : "bloques"}</span>
        <span>{en ? ({ beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" } as const)[route.difficulty] : DIFFICULTY[route.difficulty]}</span>
        <span>{duration(route.estimatedMinutes)}</span>
      </div>

      {(route.learningOutcome !== "" || route.prerequisites.length > 0) && (
        <section className="route-brief">
          {route.learningOutcome !== "" && <div><span className="eyebrow">{en ? "By the end" : "Al terminar"}</span><p>{route.learningOutcome}</p></div>}
          {route.prerequisites.length > 0 && <div><span className="eyebrow">{en ? "Before starting" : "Antes de empezar"}</span><ul>{route.prerequisites.map((item) => <li key={item}>{item}</li>)}</ul></div>}
        </section>
      )}

      <div className="page-heading">
        <div>
          <h1 className="article-title">{route.title}</h1>
          {route.description !== "" && <p className="article-summary">{route.description}</p>}
        </div>
        {canAdmin && (
          <a className="button" href={hrefFor({ view: "route-editor", domain, slug: route.slug })}>
            {en ? "Edit" : "Editar"}
          </a>
        )}
        {route.status === "published" && <button className={`button${tracked ? " is-primary" : ""}`} type="button" onClick={() => tracked ? learningStateStore.untrackRoute(route.id) : learningStateStore.trackRoute(route.id)}>{tracked ? (en ? "Following this path" : "Ruta en seguimiento") : (en ? "Track this learning path" : "Seguir esta ruta")}</button>}
      </div>

      {tracked && <section className="route-progress" aria-label={en ? "Personal path progress" : "Progreso personal de la ruta"}><p><strong>{completedConcepts}</strong> / {requiredConceptIds.length} {en ? "required concepts understood" : "conceptos requeridos entendidos"} · {routeProgress}%</p><progress max="100" value={routeProgress}>{routeProgress}%</progress><a href={hrefFor({ view: "learning-progress" })}>{en ? "View all my learning" : "Ver todo mi aprendizaje"}</a></section>}

      {route.blocks.length === 0 ? (
        <p className="empty">{en ? "This path has no blocks yet." : "Esta ruta todavía no tiene bloques."}</p>
      ) : (
        <ol className="route-blocks">
          {route.blocks.map((item) => (
            <Block key={item.id} block={item} domain={route.domain.code} routeSlug={route.slug} />
          ))}
        </ol>
      )}

      {/*
        Debajo de los bloques y no arriba: primero se lee lo que alguien escribio y
        despues lo que el grafo anade. Invertirlo pondria la voz derivada delante de
        la editorial.
      */}
      {insight !== null && <RouteDerived insight={insight} />}
    </article>
  );
}
