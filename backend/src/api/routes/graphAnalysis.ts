/**
 * Analisis derivado del grafo. Publico, como el resto de la lectura.
 *
 * Todo lo que hay aqui se CALCULA en cada peticion sobre un snapshot en memoria
 * (ver graph/snapshot.ts): no hay ninguna columna con un prerrequisito, una
 * distancia ni un contador de rutas. La regla de la fase es que lo derivable no se
 * persiste, porque una copia de algo calculable es una copia que se desincroniza.
 *
 * Que el snapshot este cacheado por revision del grafo es lo que hace que eso sea
 * barato: la primera peticion tras un merge paga cuatro consultas, las siguientes
 * pagan una de revision. Nada de esto necesita cola, cron ni Redis.
 */
import { Router } from "express";
import { db } from "../../db/client.js";
import { buildConceptInsight, buildGraphMetrics, buildRouteInsight } from "../../graph/insight.js";
import { loadGraphSnapshot } from "../../graph/snapshot.js";
import { findPaths, MAX_ALLOWED_DEPTH, MAX_ALLOWED_LIMIT } from "../../graph/traversal.js";
import { isGraphPerspective, type GraphPerspective } from "../../graph/types.js";
import { BadRequestError, NotFoundError } from "../../lib/errors.js";
import { parsePositiveInt } from "../../lib/parse.js";
import { localeFromRequest } from "../../translation/locale.js";
import { handler, pathParam } from "../middleware.js";

export const graphAnalysisRouter = Router();

const SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/**
 * Un slug de la query. Se valida con la misma expresion que el resto del
 * proyecto: no por el recorrido, que sencillamente no encontraria nada, sino para
 * que "?from=<script>" responda 400 en vez de 200 con lista vacia.
 */
function requireSlugParam(raw: unknown, name: string): string {
  if (typeof raw !== "string" || !SLUG_RE.test(raw)) {
    throw new BadRequestError(
      `"${name}" debe ser el slug de un concepto (ej. "tcp", "control-de-flujo").`,
      { received: raw },
    );
  }
  return raw;
}

function parsePerspective(raw: unknown): GraphPerspective | undefined {
  if (raw === undefined || raw === "") return undefined;
  if (!isGraphPerspective(raw)) {
    throw new BadRequestError(
      '"perspective" debe ser all, architecture, dependencies, learning o comparisons.',
      { received: raw },
    );
  }
  return raw;
}

/**
 * Todo el analisis de una ficha en UNA peticion.
 *
 * Es una sola respuesta y no siete endpoints por seccion porque las siete
 * secciones se calculan sobre el mismo snapshot: separarlas multiplicaria las
 * idas y vueltas sin ahorrar ni un calculo.
 *
 * Lo que NO devuelve son las aristas del concepto ni sus usos en rutas: eso ya lo
 * da `GET /concepts/:slug` y mandarlo dos veces es pedir que las dos copias
 * discrepen.
 */
graphAnalysisRouter.get(
  "/concepts/:slug/insight",
  handler(async (req, res) => {
    const slug = pathParam(req, "slug");
    const perspective = parsePerspective(req.query["perspective"]);
    const maxDepth = parsePositiveInt(req.query["maxDepth"], 3, {
      max: MAX_ALLOWED_DEPTH,
      path: "maxDepth",
    });
    const limit = parsePositiveInt(req.query["limit"], 12, {
      max: MAX_ALLOWED_LIMIT,
      path: "limit",
    });

    const snapshot = await loadGraphSnapshot(db, localeFromRequest(req));
    const insight = buildConceptInsight(snapshot, slug, {
      maxDepth,
      limit,
      ...(perspective !== undefined ? { perspective } : {}),
    });
    if (insight === null) throw new NotFoundError(`No existe el concepto "${slug}".`);
    res.json(insight);
  }),
);

/**
 * Analisis derivado de una ruta. Complementa la estructura editorial; no la
 * reordena ni le anade conceptos.
 */
graphAnalysisRouter.get(
  "/routes/:slug/insight",
  handler(async (req, res) => {
    const slug = pathParam(req, "slug");
    const snapshot = await loadGraphSnapshot(db, localeFromRequest(req));
    const insight = buildRouteInsight(snapshot, slug);
    if (insight === null) {
      // Una ruta sin bloques existe y no tiene nada alrededor que analizar. Se
      // distingue de "no existe" mirando la tabla, porque un 404 aqui mandaria a
      // la interfaz a ensenar un error sobre una ruta que si esta.
      const exists = await db
        .selectFrom("learning_path")
        .select("id")
        .where("slug", "=", slug)
        .executeTakeFirst();
      if (exists === undefined) throw new NotFoundError(`No existe la ruta "${slug}".`);
      res.json(null);
      return;
    }
    res.json(insight);
  }),
);

/**
 * Caminos derivados entre dos conceptos.
 *
 * **No son rutas de aprendizaje.** Una ruta la escribe una persona, tiene bloques
 * y pasa por revision; esto es una consecuencia de las aristas y se recalcula
 * solo. Viven en endpoints distintos justamente para que nadie los confunda: el
 * dia que se mezclaran, "el grafo sugiere" pasaria a leerse como "alguien
 * recomienda".
 */
graphAnalysisRouter.get(
  "/graph/paths",
  handler(async (req, res) => {
    const from = requireSlugParam(req.query["from"], "from");
    const to = requireSlugParam(req.query["to"], "to");
    const maxDepth = parsePositiveInt(req.query["maxDepth"], 5, {
      max: MAX_ALLOWED_DEPTH,
      path: "maxDepth",
    });
    const maxPaths = parsePositiveInt(req.query["maxPaths"], 3, { max: 10, path: "maxPaths" });
    const direction = req.query["direction"] === "down" ? "down" : "up";
    const lens = req.query["lens"] === "dependencies" ? "dependencies" : "learning";

    const snapshot = await loadGraphSnapshot(db, localeFromRequest(req));
    const source = snapshot.conceptBySlug.get(from);
    const target = snapshot.conceptBySlug.get(to);
    if (source === undefined) throw new NotFoundError(`No existe el concepto "${from}".`);
    if (target === undefined) throw new NotFoundError(`No existe el concepto "${to}".`);

    const paths = findPaths(snapshot, source.id, target.id, {
      lens,
      direction,
      maxDepth,
      maxPaths,
    });

    res.json({
      revision: snapshot.revision,
      from: { slug: source.slug, name: source.name },
      to: { slug: target.slug, name: target.name },
      /** `derived` deja escrito en la respuesta que esto no lo firma nadie. */
      origin: "derived" as const,
      items: paths.map((path) => ({
        length: path.length,
        weight: path.weight,
        concepts: path.concepts.map((concept) => ({
          slug: concept.slug,
          name: concept.name,
          status: concept.status,
        })),
        steps: path.steps.map((step) => ({
          from: step.from.slug,
          to: step.to.slug,
          via: step.via,
        })),
      })),
    });
  }),
);

/**
 * Vista agregada: que conceptos son centrales, cuales unen áreas, cuales son el
 * suelo y cuales muy especificos.
 *
 * Las metricas van con su nombre tecnico porque este endpoint es para entender el
 * grafo, no para pintar una ficha. Lo que llega a la interfaz de lectura es la
 * etiqueta legible (`role`), nunca el numero.
 */
graphAnalysisRouter.get(
  "/graph/metrics",
  handler(async (req, res) => {
    const limit = parsePositiveInt(req.query["limit"], 8, { max: 25, path: "limit" });
    const snapshot = await loadGraphSnapshot(db, localeFromRequest(req));
    res.json(buildGraphMetrics(snapshot, limit));
  }),
);
