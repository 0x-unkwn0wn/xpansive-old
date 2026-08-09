/**
 * Que estados de traduccion se pueden leer, en un solo sitio.
 *
 * Estaban repetidos como literales en diez consultas, y al añadir `reviewed` en
 * la 0038 cada una era una oportunidad de olvidarse y dejar invisible una
 * traduccion que una persona habia aprobado. Ahora la lista se importa.
 */
import type { TranslationStatus } from "../db/schema.js";

/**
 * Traducciones que se sirven como contenido: generadas y limpias, corregidas a
 * mano o confirmadas por una persona.
 */
export const READABLE_TRANSLATION_STATUSES: readonly TranslationStatus[] = [
  "published",
  "manual",
  "reviewed",
];

/**
 * Ademas, las marcadas para revision. Se usa donde el valor es una ETIQUETA
 * corta —el nombre de un nodo del mapa, el de un extremo de una arista— y una
 * etiqueta imperfecta se lee mejor que un hueco en español a mitad de una
 * interfaz en ingles.
 */
export const LABEL_TRANSLATION_STATUSES: readonly TranslationStatus[] = [
  ...READABLE_TRANSLATION_STATUSES,
  "needs_review",
];
