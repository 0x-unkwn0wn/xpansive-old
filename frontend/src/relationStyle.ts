/**
 * Lenguaje visual de los tipos de relacion.
 *
 * Es la pieza que une las dos vistas: el color y el trazo con que se dibuja
 * "requiere" en el articulo son los mismos que en el mapa, asi que quien aprende
 * a leerlos en un sitio los reconoce en el otro.
 *
 * El trazo no decora, codifica la politica del tipo, que es informacion real que
 * el backend ya publica en /relation-types:
 *
 *   allow_cycles = false   linea continua   la dependencia es estricta y aciclica
 *   allow_cycles = true    linea a trazos   admite ir y volver
 *   is_symmetric           sin punta        no tiene direccion
 *   one-to-one             trazo grueso     el vinculo es exclusivo
 *
 * El COLOR identifica el TIPO concreto. El grupo semantico sigue sirviendo para
 * agrupar y filtrar, pero no puede decidir el color: doce tipos repartidos en
 * seis grupos producirian seis pares indistinguibles en el propio mapa.
 *
 * La asignacion se hace despues de ordenar el catalogo por codigo, por lo que no
 * depende del orden de llegada del API. La paleta tiene doce tintas deliberadamente
 * separadas y calibradas para el fondo negro de la interfaz. El trazo, la punta,
 * el grosor y la etiqueta siguen siendo canales secundarios de lectura.
 */
import type { RelationType } from "./api/types.js";

const NEUTRAL = "#868686"; // == --ink-faint. Sin grupo declarado: no reclama color propio.

/** Doce colores categoricos: uno por cada tipo del catalogo actual. */
const TYPE_COLORS = [
  "#4c9eff", // azul de instrumentacion
  "#f2a23a", // naranja
  "#62c47a", // verde
  "#ef6670", // rojo coral
  "#b38af3", // violeta
  "#35c2c8", // turquesa
  "#d6c84b", // amarillo
  "#e477b5", // rosa
  "#8fbe45", // lima
  "#e07b45", // terracota
  "#7b83e8", // indigo
  "#b99570", // arena
] as const;

export interface RelationStyle {
  code: string;
  label: string;
  inverseLabel: string | null;
  color: string;
  /** Patron de guiones para SVG y Cytoscape; null = linea continua. */
  dashed: boolean;
  /** Grosor en px. */
  width: number;
  /** Los tipos simetricos se dibujan sin punta de flecha. */
  directed: boolean;
  cardinality: RelationType["cardinality"];
  allowCycles: boolean;
  /**
   * Semantica que publica el backend (0028). Viaja dentro del estilo porque los
   * dos sitios que ya reciben este mapa —la ficha y el mapa— son exactamente los
   * que necesitan agrupar y filtrar. Anadir un segundo canal para lo mismo seria
   * la forma comoda de que uno de los dos se quedara desactualizado.
   */
  group: RelationType["group"];
  direction: RelationType["direction"];
  /** Menor va antes. Es el orden en que se pintan los grupos y sus filas. */
  priority: number;
  /** La arista ordena el conocimiento (dependencia o aprendizaje). */
  structural: boolean;
}

export type RelationStyleMap = Map<string, RelationStyle>;

export function buildRelationStyles(types: readonly RelationType[]): RelationStyleMap {
  const ordered = [...types].sort((a, b) => a.code.localeCompare(b.code));
  const map: RelationStyleMap = new Map();

  ordered.forEach((type, index) => {
    map.set(type.code, {
      code: type.code,
      label: type.label,
      inverseLabel: null,
      color: TYPE_COLORS[index % TYPE_COLORS.length]!,
      dashed: type.allowCycles,
      width: type.cardinality === "one-to-one" ? 3 : 1.5,
      directed: !type.isSymmetric,
      cardinality: type.cardinality,
      allowCycles: type.allowCycles,
      group: type.group,
      direction: type.direction,
      priority: type.displayPriority,
      structural: type.inDependencies || type.inLearning,
    });
  });

  // La etiqueta inversa se resuelve en una segunda pasada: hace falta que los
  // dos tipos del par ya esten en el mapa.
  for (const type of ordered) {
    if (type.inverseCode === null) continue;
    const style = map.get(type.code);
    const inverse = map.get(type.inverseCode);
    if (style && inverse) style.inverseLabel = inverse.label;
  }

  return map;
}

/** Estilo de reserva para un tipo que no viene en el catalogo del dominio. */
export const FALLBACK_STYLE: RelationStyle = {
  code: "?",
  label: "Relacion",
  inverseLabel: null,
  color: NEUTRAL,
  dashed: true,
  width: 1.5,
  directed: true,
  cardinality: "many-to-many",
  allowCycles: true,
  // Un tipo desconocido no se cuela en ninguna seccion con significado: cae en
  // "otras" y no ordena nada. Es el mismo defecto prudente que la columna.
  group: "other",
  direction: "neutral",
  priority: 99,
  structural: false,
};

export function styleFor(map: RelationStyleMap, code: string): RelationStyle {
  return map.get(code) ?? FALLBACK_STYLE;
}

/** Descripcion en palabras de la politica del tipo, para leyendas y tooltips. */
export function describePolicy(style: RelationStyle, locale: "es" | "en" = "es"): string {
  const parts: string[] = [];
  if (locale === "en") {
    parts.push(style.directed ? "directed" : "symmetric");
    parts.push(style.allowCycles ? "allows cycles" : "acyclic");
    if (style.cardinality === "one-to-one") parts.push("one-to-one");
  } else {
    parts.push(style.directed ? "dirigida" : "simetrica");
    parts.push(style.allowCycles ? "admite ciclos" : "aciclica");
    if (style.cardinality === "one-to-one") parts.push("uno a uno");
  }
  return parts.join(" · ");
}
