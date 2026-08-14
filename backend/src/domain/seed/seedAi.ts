/**
 * Seed aditivo e idempotente del área "Inteligencia Artificial".
 *
 * Sus relaciones y bloques de ruta reutilizan conceptos de data-ai
 * (modernDomains), data-platforms y responsible-tech (expansionDomains), asi
 * que debe correr despues de seedModernDomains y seedExpansionDomains — ver
 * el orden en package.json y en test/seedOrder.test.ts.
 */
import { closeDb } from "../../db/client.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import * as aiData from "./aiDomain.js";
import { seedArea, type AreaSeedResult } from "./seedDatabase.js";

export function seedAi(): Promise<AreaSeedResult> {
  return seedArea(aiData);
}

if (isEntrypoint(import.meta.url)) {
  try {
    const result = await seedAi();
    console.log(`Área "${aiData.domainCode}" ${result.domainCreated ? "creada" : "conservada"}.`);
    console.log(`  conceptos creados      ${result.conceptsCreated}`);
    console.log(`  relaciones creadas     ${result.relationsCreated}`);
    console.log(`  rutas creadas          ${result.routesCreated}`);
  } finally {
    await closeDb();
  }
}
