import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import openapiTS, { astToString, type OpenAPI3 } from "openapi-typescript";
import { repoRoot } from "../config.js";
import { buildOpenApiDocument } from "./openapi.js";

const output = resolve(repoRoot, "frontend", "src", "api", "generated.ts");
const check = process.argv.includes("--check");

const document = JSON.parse(JSON.stringify(buildOpenApiDocument())) as OpenAPI3;
const ast = await openapiTS(document, {
  alphabetize: true,
  propertiesRequiredByDefault: true,
  silent: true,
});
const contents = astToString(ast);

if (check) {
  const current = await readFile(output, "utf8").catch(() => "");
  if (current !== contents) {
    console.error("Los tipos del cliente no coinciden con OpenAPI. Ejecuta npm run contract:generate.");
    process.exitCode = 1;
  }
} else {
  await writeFile(output, contents, "utf8");
  console.log(`Tipos OpenAPI generados en ${output}`);
}
