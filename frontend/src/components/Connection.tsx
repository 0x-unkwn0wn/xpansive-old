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
import { relationVerb } from "../relationSemantics.js";
import { styleFor, type RelationStyleMap } from "../relationStyle.js";
import { RelationWire } from "./RelationWire.js";
import { useI18n } from "../i18n.js";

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

  // Al mirar una arista entrante, el verbo correcto es el del tipo inverso. La
  // resolucion vive en relationSemantics porque la frase derivada de la ficha
  // necesita exactamente el mismo verbo, y dos copias acabarian discrepando.
  const verb = relationVerb(style, outgoing, locale);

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

      <RelationWire style={style} outgoing={outgoing} />

      <span className="connection-target">
        {relation.other.name}
        <span className="slug">/{relation.other.slug}</span>
      </span>
    </a>
  );
}
