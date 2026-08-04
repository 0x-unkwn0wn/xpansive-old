import { closeDb } from "../../db/client.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import { expansionDomains } from "./expansionDomains.js";
import { seedArea, type AreaSeedResult } from "./seedDatabase.js";

export async function seedExpansionDomains(): Promise<AreaSeedResult[]> {
  const results: AreaSeedResult[] = [];
  for (const domain of expansionDomains) results.push(await seedArea(domain));
  return results;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const results = await seedExpansionDomains();
    results.forEach((result, index) => {
      console.log(`Área "${expansionDomains[index]!.domainCode}": ${result.conceptsCreated} conceptos, ${result.relationsCreated} relaciones, ${result.routesCreated} rutas.`);
    });
  } finally { await closeDb(); }
}
