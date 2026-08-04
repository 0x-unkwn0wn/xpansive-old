import { closeDb } from "../../db/client.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import { modernDomains } from "./modernDomains.js";
import { seedArea, type AreaSeedResult } from "./seedDatabase.js";

export async function seedModernDomains(): Promise<AreaSeedResult[]> {
  const results: AreaSeedResult[] = [];
  for (const domain of modernDomains) results.push(await seedArea(domain));
  return results;
}

if (isEntrypoint(import.meta.url)) {
  try {
    const results = await seedModernDomains();
    for (const [index, result] of results.entries()) {
      const domain = modernDomains[index]!;
      console.log(`Área "${domain.domainCode}" ${result.domainCreated ? "creada" : "conservada"}.`);
      console.log(`  conceptos creados      ${result.conceptsCreated}`);
      console.log(`  relaciones creadas     ${result.relationsCreated}`);
      console.log(`  rutas creadas          ${result.routesCreated}`);
    }
  } finally {
    await closeDb();
  }
}
