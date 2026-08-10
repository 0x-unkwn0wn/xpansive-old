import { closeDb } from "../../db/client.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import { expansionDomains } from "./expansionDomains.js";
import { seedArea, type AreaSeedResult } from "./seedDatabase.js";

/**
 * Algunas rutas son transversales: plataformas de datos reutiliza conceptos de
 * tecnología responsable. En una base vacía esa área debe sembrarse primero;
 * en una base existente el orden sigue siendo inocuo por idempotencia.
 */
export const expansionSeedOrder = [
  ...expansionDomains.filter((domain) => domain.domainCode === "responsible-tech"),
  ...expansionDomains.filter((domain) => domain.domainCode !== "responsible-tech"),
];

export async function seedExpansionDomains(): Promise<AreaSeedResult[]> {
  const results: AreaSeedResult[] = [];
  for (const domain of expansionSeedOrder) results.push(await seedArea(domain));
  return results;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const results = await seedExpansionDomains();
    results.forEach((result, index) => {
      console.log(`Área "${expansionSeedOrder[index]!.domainCode}": ${result.conceptsCreated} conceptos, ${result.relationsCreated} relaciones, ${result.routesCreated} rutas.`);
    });
  } finally { await closeDb(); }
}
