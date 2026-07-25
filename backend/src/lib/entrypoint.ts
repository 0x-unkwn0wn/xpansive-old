import { pathToFileURL } from "node:url";

/**
 * True si el modulo dado es el que se esta ejecutando directamente (`node fichero`),
 * en vez de haber sido importado. pathToFileURL normaliza las rutas de Windows
 * (C:\... -> file:///C:/...), que es donde falla la comparacion ingenua.
 */
export function isEntrypoint(moduleUrl: string): boolean {
  const invoked = process.argv[1];
  if (invoked === undefined) return false;
  return moduleUrl === pathToFileURL(invoked).href;
}
