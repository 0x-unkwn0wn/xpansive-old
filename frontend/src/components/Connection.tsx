/**
 * Una arista del grafo, vista desde uno de sus extremos.
 *
 * El cable se dibuja en SVG con el trazo REAL del tipo, el mismo que usa el
 * mapa: mismo color, mismo patron de guiones, mismo grosor, y punta de flecha
 * solo si el tipo es dirigido. Quien aprende a leer "requiere" aqui lo reconoce
 * alla sin leyenda.
 *
 * La direccion se lee de izquierda a derecha desde el concepto que se esta
 * mirando: una arista entrante se dibuja con la flecha apuntando hacia la
 * izquierda y se etiqueta con el verbo inverso ("es requerido por"), que es
 * exactamente para lo que existe `inverse_type_id` en el modelo.
 */
import type { AdjacentRelation } from "../api/types.js";
import { hrefFor } from "../router.js";
import { styleFor, type RelationStyleMap } from "../relationStyle.js";
import { useI18n } from "../i18n.js";

const ENGLISH_RELATIONS: Record<string, [string, string]> = {
  alternative_to: ["is an alternative to", "is an alternative to"], compares_with: ["compares with", "compares with"], encapsulated_by: ["is encapsulated by", "encapsulates"], encapsulates: ["encapsulates", "is encapsulated by"], exposed_by: ["is exposed by", "exposes"], exposes: ["exposes", "is exposed by"], hosts: ["hosts", "is hosted by"], implements: ["implements", "is implemented by"], part_of: ["is part of", "contains"], preceded_by: ["is preceded by", "precedes"], produced_by: ["is produced by", "produces"], produces: ["produces", "is produced by"], required_by: ["is required by", "requires"], requires: ["requires", "is required by"], runs_on: ["runs on", "runs"], secured_by: ["is secured by", "secures"], secures: ["secures", "is secured by"], succeeds: ["succeeds", "is succeeded by"], uses: ["uses", "is used by"],
};

interface Props {
  relation: AdjacentRelation;
  styles: RelationStyleMap;
}

export function Connection({ relation, styles }: Props) {
  const { locale } = useI18n();
  const style = styleFor(styles, relation.type.code);
  const outgoing = relation.direction === "outgoing";

  // Aqui habia que distinguir si la arista cruzaba de dominio, para cualificar
  // el slug y componer bien el enlace. Con un solo catalogo no hay cruce que
  // senalar: el slug identifica al otro extremo y punto.

  // Al mirar una arista entrante, el verbo correcto es el del tipo inverso.
  // Si el tipo no declara inversa, se marca la direccion con un prefijo en vez
  // de mentir con el verbo directo.
  const english = ENGLISH_RELATIONS[relation.type.code];
  const verb = locale === "en" && english !== undefined
    ? english[outgoing ? 0 : 1]
    : outgoing ? style.label : (style.inverseLabel ?? `← ${style.label}`);

  const markerId = `arrow-${style.code}-${outgoing ? "out" : "in"}`;

  return (
    <a
      className={
        `connection` +
        `${relation.other.status === "deprecated" ? " is-deprecated" : ""}`
      }
      href={hrefFor({ view: "article", slug: relation.other.slug })}
      title={`${relation.other.name} · ${style.code}`}
    >
      <span className="connection-verb" style={{ color: style.color }}>
        {verb}
      </span>

      <svg
        className="connection-wire"
        width="40"
        height="12"
        viewBox="0 0 40 12"
        aria-hidden="true"
      >
        {style.directed && (
          <defs>
            <marker
              id={markerId}
              markerWidth="6"
              markerHeight="6"
              refX="5"
              refY="3"
              orient="auto"
            >
              <path d="M0,0 L6,3 L0,6 z" fill={style.color} />
            </marker>
          </defs>
        )}
        <line
          x1={outgoing ? 0 : 40}
          y1="6"
          x2={outgoing ? 34 : 6}
          y2="6"
          stroke={style.color}
          strokeWidth={style.width}
          strokeDasharray={style.dashed ? "4 3" : undefined}
          markerEnd={style.directed ? `url(#${markerId})` : undefined}
        />
      </svg>

      <span className="connection-target">
        {relation.other.name}
        <span className="slug">/{relation.other.slug}</span>
      </span>
    </a>
  );
}
