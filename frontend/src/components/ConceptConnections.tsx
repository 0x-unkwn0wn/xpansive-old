/**
 * Las conexiones de una ficha, agrupadas por significado.
 *
 * Antes era una lista plana ordenada por codigo de tipo: correcta y dificil de
 * leer, porque ponia "encapsula", "es alternativa a" y "requiere" en la misma
 * columna como si fueran la misma clase de afirmacion. No lo son, y el modelo ya
 * sabia distinguirlas — lo que faltaba era decirlo en la pantalla.
 *
 * Cada grupo lleva un titulo y una linea de por que existe. El grupo se lee de la
 * metadata del tipo (`relation_type.semantic_group`, 0028), no de una lista de
 * codigos aqui dentro: si manana un tipo cambia de familia, esta pantalla se enteta
 * sin tocarla.
 *
 * Los grupos con una sola arista NO se colapsan en "otras": el titulo es la mitad
 * de la informacion. "Comparaciones: Podman" dice algo que "Podman" no dice.
 */
import type { AdjacentRelation } from "../api/types.js";
import { useI18n } from "../i18n.js";
import { groupConnections, groupHint, groupTitle } from "../relationSemantics.js";
import type { RelationStyleMap } from "../relationStyle.js";
import { hrefFor, type RelationTriple } from "../router.js";
import { Connection } from "./Connection.js";

interface Props {
  slug: string;
  relations: readonly AdjacentRelation[];
  styles: RelationStyleMap;
  canEdit: boolean;
  /** Etiquetas de las acciones, que las trae la vista para no duplicar el copy. */
  actionLabels: { reclassify: string; withdraw: string };
}

/**
 * El trio que nombra la arista, visto desde el concepto que se lee.
 *
 * En una arista entrante los extremos van al reves que en la lectura: el otro
 * concepto es el origen. `type.code` es siempre el tipo REAL del borde (el verbo
 * inverso es solo como se lee), asi que no hay que invertirlo.
 */
export function tripleFor(slug: string, relation: AdjacentRelation): RelationTriple {
  return relation.direction === "outgoing"
    ? { sourceSlug: slug, relationType: relation.type.code, targetSlug: relation.other.slug }
    : { sourceSlug: relation.other.slug, relationType: relation.type.code, targetSlug: slug };
}

export function ConceptConnections({ slug, relations, styles, canEdit, actionLabels }: Props) {
  const { locale } = useI18n();
  /*
   * Las equivalencias se quedan fuera a proposito: se pintan arriba, junto a los
   * alias, porque son una afirmacion de IDENTIDAD y no una relacion mas. Ponerlas
   * en los dos sitios seria la primera duplicacion visual de la ficha.
   */
  const groups = groupConnections(relations, styles).filter(
    (group) => group.group !== "equivalence",
  );

  return (
    <div className="connection-groups">
      {groups.map((group) => (
        <section className="connection-group" key={group.group}>
          <h3 className="connection-group-title">
            {groupTitle(group.group, locale)}
            <span className="connection-group-count">{group.relations.length}</span>
          </h3>
          <p className="connection-group-hint">{groupHint(group.group, locale)}</p>
          <div className="connections">
            {group.relations.map((relation) => {
              const triple = tripleFor(slug, relation);
              return (
                <div className="connection-row" key={relation.relationId}>
                  <Connection relation={relation} styles={styles} />
                  {canEdit && (
                    <span className="connection-actions">
                      <a
                        className="connection-action"
                        href={hrefFor({ view: "propose-relation", kind: "edit_relation", triple })}
                        title={`${actionLabels.reclassify}: ${triple.sourceSlug} ${triple.relationType} ${triple.targetSlug}`}
                      >
                        {actionLabels.reclassify}
                      </a>
                      <a
                        className="connection-action is-danger"
                        href={hrefFor({
                          view: "propose-relation",
                          kind: "deprecate_relation",
                          triple,
                        })}
                        title={`${actionLabels.withdraw}: ${triple.sourceSlug} ${triple.relationType} ${triple.targetSlug}`}
                      >
                        {actionLabels.withdraw}
                      </a>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
