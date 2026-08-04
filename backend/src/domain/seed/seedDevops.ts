/** Seed aditivo del área DevOps sobre el catálogo global. */
import { closeDb } from "../../db/client.js";
import { isEntrypoint } from "../../lib/entrypoint.js";
import * as devops from "./devopsDomain.js";
import { seedArea, type AreaSeedResult } from "./seedDatabase.js";

export function seedDevops(): Promise<AreaSeedResult> {
  return seedArea(devops);
}

if (isEntrypoint(import.meta.url)) {
  try {
    const result = await seedDevops();
    console.log(`Área "${devops.domainCode}" ${result.domainCreated ? "creada" : "conservada"}.`);
    console.log(`  conceptos creados      ${result.conceptsCreated}`);
    console.log(`  relaciones creadas     ${result.relationsCreated}`);
    console.log(`  rutas creadas          ${result.routesCreated}`);
  } finally {
    await closeDb();
  }
}
