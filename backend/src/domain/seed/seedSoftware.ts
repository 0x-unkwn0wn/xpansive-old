import { closeDb } from "../../db/client.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import { seedArea, type AreaSeedResult } from "./seedDatabase.js";
import * as software from "./softwareDomain.js";

export function seedSoftware(): Promise<AreaSeedResult> { return seedArea(software); }

if (isEntrypoint(import.meta.url)) {
  try {
    const result = await seedSoftware();
    console.log(`Área "${software.domainCode}" ${result.domainCreated ? "creada" : "conservada"}.`);
    console.log(`  conceptos creados      ${result.conceptsCreated}`);
    console.log(`  relaciones creadas     ${result.relationsCreated}`);
    console.log(`  rutas creadas          ${result.routesCreated}`);
  } finally { await closeDb(); }
}
