/**
 * Vista articulo: un concepto vigente, con lo que lo respalda y lo que lo rodea.
 *
 * El orden de las secciones es una afirmacion sobre el modelo. Las CONEXIONES
 * van antes que el cuerpo porque un concepto aqui no es una pagina suelta: es un
 * nodo, y saber de que depende dice tanto como el texto. Las FUENTES no son
 * notas al pie: el principio 3 dice que nada se publica sin respaldo, asi que
 * tienen seccion propia. Y la HISTORIA se muestra siempre, porque el grafo esta
 * versionado y ocultarlo seria fingir que el contenido es definitivo.
 */
import { useEffect, useState } from "react";
import { api, ApiError, asApiError } from "../api/client.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import type {
  AdjacentRelation,
  ConceptDetail,
  ConceptVersionEntry,
  RelationSummary,
} from "../api/types.js";
import { Connection } from "../components/Connection.js";
import { hrefFor, type RelationTriple } from "../router.js";
import type { RelationStyleMap } from "../relationStyle.js";

interface Props {
  domain: string;
  slug: string;
  styles: RelationStyleMap;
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

/**
 * El trio que nombra la arista, visto desde el concepto que se esta leyendo.
 *
 * En una arista entrante los extremos van al reves que en la lectura: el otro
 * concepto es el origen. `type.code` es siempre el tipo REAL del borde (el verbo
 * inverso es solo como se lee), asi que no hay que invertirlo.
 */
function tripleFor(slug: string, relation: AdjacentRelation): RelationTriple {
  return relation.direction === "outgoing"
    ? {
        sourceSlug: slug,
        relationType: relation.type.code,
        targetSlug: relation.other.slug,
      }
    : {
        sourceSlug: relation.other.slug,
        relationType: relation.type.code,
        targetSlug: slug,
      };
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("es-ES", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Agrupa las aristas por tipo y direccion, para que el lector vea "todo lo que
 * este concepto requiere" junto en vez de una lista plana desordenada.
 */
function groupConnections(relations: readonly AdjacentRelation[]): AdjacentRelation[] {
  return [...relations].sort((a, b) => {
    if (a.type.code !== b.type.code) return a.type.code.localeCompare(b.type.code);
    if (a.direction !== b.direction) return a.direction === "outgoing" ? -1 : 1;
    return a.other.name.localeCompare(b.other.name);
  });
}

export function ArticleView({ domain, slug, styles }: Props) {
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState<ApiError | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);

    Promise.all([
      api.concept(domain, slug),
      api.conceptVersions(domain, slug),
      // El detalle del concepto solo trae las aristas vigentes. Las retiradas se
      // piden aparte, y no hizo falta tocar el backend: /relations ya filtra por
      // concepto y por estado.
      api.relations(domain, { concept: slug, status: "deprecated" }),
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
  }, [domain, slug]);

  if (error !== null) {
    return <ErrorNotice title={`No se pudo abrir /${domain}/${slug}`} cause={error} />;
  }

  if (data === null) return <p className="loading">Cargando…</p>;

  const { concept, versions, retired } = data;
  const connections = groupConnections(concept.relations);
  const retiredConnections = groupConnections(retired);

  return (
    <article className="article">
      <div className="article-meta">
        <span className="article-slug">
          /{domain}/{concept.slug}
        </span>
        <span>
          v{concept.versionNum} · <span className={`state state-${concept.status}`}>
            {STATE_LABEL[concept.status] ?? concept.status}
          </span>
        </span>
      </div>

      <h1 className="article-title">{concept.name}</h1>

      {concept.aliases.length > 0 && (
        <p className="article-aliases">
          {concept.aliases.map((alias) => (
            <span key={alias}>{alias}</span>
          ))}
        </p>
      )}

      {concept.summary !== null && <p className="article-summary">{concept.summary}</p>}

      <section className="section">
        <h2 className="section-heading">
          Conexiones {connections.length > 0 && `· ${connections.length}`}
        </h2>
        {connections.length === 0 ? (
          <p className="empty">
            Este concepto todavia no esta conectado con ningun otro.
          </p>
        ) : (
          <div className="connections">
            {connections.map((relation) => {
              const triple = tripleFor(slug, relation);
              return (
                <div className="connection-row" key={relation.relationId}>
                  <Connection domain={domain} relation={relation} styles={styles} />
                  <span className="connection-actions">
                    <a
                      className="connection-action"
                      href={hrefFor({
                        view: "propose-relation",
                        domain,
                        kind: "edit_relation",
                        triple,
                      })}
                      title={`Reclasificar: ${triple.sourceSlug} ${triple.relationType} ${triple.targetSlug}`}
                    >
                      reclasificar
                    </a>
                    <a
                      className="connection-action is-danger"
                      href={hrefFor({
                        view: "propose-relation",
                        domain,
                        kind: "deprecate_relation",
                        triple,
                      })}
                      title={`Retirar: ${triple.sourceSlug} ${triple.relationType} ${triple.targetSlug}`}
                    >
                      retirar
                    </a>
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </section>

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
            Conexiones retiradas · {retiredConnections.length}
          </h2>
          <p className="section-note">
            Fueron ciertas y dejaron de serlo. No se borran: la arista sigue en el
            grafo con su version deprecada, y el log de eventos guarda cuando y
            por que propuesta se retiro.
          </p>
          <div className="connections is-retired">
            {retiredConnections.map((relation) => (
              <Connection
                key={relation.relationId}
                domain={domain}
                relation={relation}
                styles={styles}
              />
            ))}
          </div>
        </section>
      )}

      {concept.body !== null && concept.body.trim() !== "" && (
        <section className="section">
          <h2 className="section-heading">Desarrollo</h2>
          <div className="prose">
            {concept.body.split(/\n\s*\n/).map((paragraph, index) => (
              <p key={index}>{renderInlineCode(paragraph)}</p>
            ))}
          </div>
        </section>
      )}

      <section className="section">
        <h2 className="section-heading">
          Fuentes {concept.sources.length > 0 && `· ${concept.sources.length}`}
        </h2>
        {concept.sources.length === 0 ? (
          <p className="empty">
            Sin respaldo documental. El motor lo avisa al revisor en cada propuesta.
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

      <section className="section">
        <h2 className="section-heading">Proponer un cambio</h2>
        <div className="action-row">
          <a className="button" href={hrefFor({ view: "propose", domain, kind: "edit_concept", slug })}>
            Editar
          </a>
          <a className="button" href={hrefFor({ view: "propose", domain, kind: "create_relation", slug })}>
            Conectar con otro concepto
          </a>
          <a
            className="button is-danger"
            href={hrefFor({ view: "propose", domain, kind: "deprecate_concept", slug })}
          >
            Deprecar
          </a>
        </div>
        <p className="action-note">
          Ningun cambio entra directo: se abre una propuesta, el motor la valida y
          otra persona la revisa.
        </p>
      </section>

      <section className="section">
        <h2 className="section-heading">Historia · {concept.versionCount}</h2>
        <ul className="history">
          {versions.map((version) => (
            <li key={version.versionId}>
              <span className="version-num">v{version.versionNum}</span>
              <span className="version-date">{formatDate(version.createdAt)}</span>
              <span>{version.createdBy.username}</span>
              <span className={`state state-${version.status}`}>
                {STATE_LABEL[version.status] ?? version.status}
              </span>
            </li>
          ))}
        </ul>
      </section>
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
