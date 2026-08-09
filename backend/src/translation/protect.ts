/**
 * Proteccion de lo que no puede cambiar al traducir.
 *
 * Hay DOS estrategias distintas y la diferencia es deliberada:
 *
 *  1. **Marcadores** para lo ESTRUCTURAL —bloques de codigo, codigo en linea,
 *     URLs, rutas, enlaces `[[slug]]`—. Tiene que volver byte a byte, no admite
 *     reformulacion, y sustituirlo por un marcador opaco ademas impide que el
 *     modelo intente "arreglar" un comando.
 *
 *  2. **Instruccion + comprobacion posterior** para los NOMBRES PROPIOS (HTTP/3,
 *     QUIC, TCP, POSIX...). Enmascararlos seria peor: son palabras dentro de una
 *     frase, y un marcador opaco le quita al modelo la informacion que necesita
 *     para concordar el articulo, el numero o la preposicion. Se le dicen en el
 *     prompt y se verifica en `validate.ts` que siguen ahi.
 *
 * El marcador es una sola palabra sin guiones bajos ni simbolos a proposito: la
 * 0031 tuvo que reparar traducciones donde el motor habia separado los guiones
 * bajos de `__PHOENIX_n__` y el codigo protegido ya no se podia restaurar.
 */

/**
 * Orden importante: los bloques de codigo van antes que el codigo en linea, y
 * las URLs antes que las rutas, porque la primera alternativa que casa gana.
 */
const STRUCTURAL = new RegExp(
  [
    "```[\\s\\S]*?```", // bloque de codigo cercado
    "`[^`\\n]+`", // codigo en linea
    // URL. No se traga la puntuacion final de la frase: proteger el punto de
    // «...ver https://example.com/spec.» dejaria el marcador pegado al final de
    // la oracion y el traductor no podria puntuar la suya.
    "https?://[^\\s)<>\"']*[^\\s)<>\"'.,;:!?]",
    "\\[\\[[a-z0-9-]+\\]\\]", // enlace a concepto
    "(?<![\\w./-])(?:~|\\.{1,2})?/(?:[\\w.-]+/)*[\\w.-]+", // ruta de fichero
  ].join("|"),
  "g",
);

const TOKEN = /Z[\s_]*X[\s_]*Q[\s_]*P[\s_]*H[\s_]*X[\s_]*\d+[\s_]*Q[\s_]*X[\s_]*Z/iu;
const ANY_TOKEN = /Z[\s_]*X[\s_]*Q[\s_]*P[\s_]*H[\s_]*X[\s_]*\d+[\s_]*Q[\s_]*X[\s_]*Z/giu;

const tokenFor = (index: number): string => `ZXQPHX${index}QXZ`;

export interface ProtectedText {
  /** El texto con los fragmentos estructurales sustituidos por marcadores. */
  text: string;
  /** Los fragmentos originales, en el orden en que se encontraron. */
  values: string[];
}

/** Sustituye por marcadores todo lo que debe volver identico. */
export function protect(text: string): ProtectedText {
  const values: string[] = [];
  const masked = text.replace(STRUCTURAL, (value) => {
    const token = tokenFor(values.length);
    values.push(value);
    return token;
  });
  return { text: masked, values };
}

/**
 * Devuelve los fragmentos a su sitio. Falla en vez de entregar un texto a medias:
 * un marcador perdido significa que el traductor reescribio codigo, y publicar
 * eso en silencio es peor que reintentar el job.
 */
export function restore(text: string, values: string[]): string {
  let result = text;
  values.forEach((value, index) => {
    const token = tokenFor(index);
    const tolerant = new RegExp(
      `Z[\\s_]*X[\\s_]*Q[\\s_]*P[\\s_]*H[\\s_]*X[\\s_]*${index}[\\s_]*Q[\\s_]*X[\\s_]*Z`,
      "iu",
    );
    if (!tolerant.test(result)) {
      throw new Error(`El traductor altero o elimino el marcador protegido ${index}.`);
    }
    result = result.replace(tolerant, value);
  });
  if (ANY_TOKEN.test(result)) {
    throw new Error("El traductor invento marcadores protegidos que no existian.");
  }
  // Algunos motores separan los delimitadores de enfasis: `*texto*` pasa a
  // `* texto *`. No cambia el contenido, pero rompe el Markdown renderizado.
  return result.replace(/(\*{1,2})\s+([^*\n]+?)\s+\1/gu, "$1$2$1");
}

/** ¿Queda algun marcador sin restaurar? Lo usa la auditoria sobre lo ya guardado. */
export function hasLeftoverToken(text: string): boolean {
  return TOKEN.test(text);
}

/** Fragmentos de codigo (bloques e inline) presentes en un texto, en orden. */
export function codeFragments(text: string): string[] {
  return text.match(/```[\s\S]*?```|`[^`\n]+`/g) ?? [];
}
