import { closeDb } from "../../db/client.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import { seedArea, type AreaSeedResult } from "./seedDatabase.js";
import * as cloud from "./cloudDomain.js";

export function seedCloud(): Promise<AreaSeedResult> { return seedArea(cloud); }

if (isEntrypoint(import.meta.url)) {
  try {
    const result = await seedCloud();
    console.log(`Área "${cloud.domainCode}" ${result.domainCreated ? "creada" : "conservada"}.`);
    console.log(`  conceptos creados      ${result.conceptsCreated}`);
    console.log(`  relaciones creadas     ${result.relationsCreated}`);
    console.log(`  rutas creadas          ${result.routesCreated}`);
  } finally { await closeDb(); }
}
