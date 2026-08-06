import { closeDb, db } from "../db/client.js";
import { isEntrypoint } from "../lib/entrypoint.js";

interface Finding { source: string; previous: string; suggested: string; reason: string; location: string }

function inspect(source: string, translated: string, location: string): Finding | undefined {
  if (source === "De instrucciones a memoria" && /^Of instructions to memory$/iu.test(translated.trim())) {
    return { source, previous: translated, suggested: "From Instructions to Memory", reason: "Preposición y formulación literal no idiomáticas en un título", location };
  }
  if (/^De\s+.+\s+a\s+.+$/iu.test(source) && /^Of\s+.+\s+to\s+.+$/iu.test(translated)) {
    return { source, previous: translated, suggested: "REVISIÓN MANUAL", reason: "Posible traducción literal de la construcción titular De X a Y", location };
  }
  if (/[áéíóúñ¿¡]/iu.test(translated)) {
    return { source, previous: translated, suggested: "REVISIÓN MANUAL", reason: "Posible texto español dentro de contenido inglés", location };
  }
  return undefined;
}

export async function auditTranslations(): Promise<Finding[]> {
  const [concepts, paths] = await Promise.all([
    db.selectFrom("concept_version_translation as translation")
      .innerJoin("concept_version as source", "source.id", "translation.concept_version_id")
      .select(["source.name as source", "translation.name as translated", "translation.concept_version_id as id"])
      .where("translation.locale", "=", "en").execute(),
    db.selectFrom("learning_path_version_translation as translation")
      .innerJoin("learning_path_version as source", "source.id", "translation.path_version_id")
      .select(["source.title as source", "translation.title as translated", "translation.path_version_id as id"])
      .where("translation.locale", "=", "en").execute(),
  ]);
  return [
    ...concepts.map((row) => inspect(row.source, row.translated, `concept_version:${row.id}:name`)),
    ...paths.map((row) => inspect(row.source, row.translated, `learning_path_version:${row.id}:title`)),
  ].filter((item): item is Finding => item !== undefined);
}

async function main(): Promise<void> {
  const findings = await auditTranslations();
  if (findings.length === 0) console.log("No se encontraron traducciones sospechosas.");
  for (const item of findings) {
    console.log(`texto original: ${item.source}\ntraducción anterior: ${item.previous}\ntraducción corregida: ${item.suggested}\nmotivo: ${item.reason}\nubicación: ${item.location}\n`);
  }
}

if (isEntrypoint(import.meta.url)) main().finally(closeDb);
