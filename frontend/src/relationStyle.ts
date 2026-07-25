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
 * El color NO se asigna por codigo: se reparte por el orden alfabetico del tipo
 * dentro del dominio. Asi el motor sigue sin saber que existe "requires", y
 * cualquier dominio nuevo recibe una paleta coherente sin tocar este fichero.
 */
import type { RelationType } from "./api/types.js";

/**
 * Ocho tonos separados en el circulo cromatico, calibrados sobre el fondo
 * marino. Se repiten a partir del noveno tipo, que a esa altura ya es un
 * problema de diseno del dominio y no de la paleta.
 */
const HUES = [
  "#F2A03D", // ambar
  "#4FC3E8", // cian
  "#B78BF5", // violeta
  "#5FD39A", // menta
  "#F2758D", // rosa
  "#C9D94F", // lima
  "#7EA6F5", // azulina
  "#F0705A", // bermellon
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
      color: HUES[index % HUES.length]!,
      dashed: type.allowCycles,
      width: type.cardinality === "one-to-one" ? 3 : 1.5,
      directed: !type.isSymmetric,
      cardinality: type.cardinality,
      allowCycles: type.allowCycles,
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
  color: "#7C8BA6",
  dashed: true,
  width: 1.5,
  directed: true,
  cardinality: "many-to-many",
  allowCycles: true,
};

export function styleFor(map: RelationStyleMap, code: string): RelationStyle {
  return map.get(code) ?? FALLBACK_STYLE;
}

/** Descripcion en palabras de la politica del tipo, para leyendas y tooltips. */
export function describePolicy(style: RelationStyle): string {
  const parts: string[] = [];
  parts.push(style.directed ? "dirigida" : "simetrica");
  parts.push(style.allowCycles ? "admite ciclos" : "aciclica");
  if (style.cardinality === "one-to-one") parts.push("uno a uno");
  return parts.join(" · ");
}
