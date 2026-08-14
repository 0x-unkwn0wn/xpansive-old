import { describe, expect, it } from "vitest";
import * as cs from "../src/domain/seed/csDomain.js";
import * as database from "../src/domain/seed/dbDomain.js";
import * as devops from "../src/domain/seed/devopsDomain.js";
import * as software from "../src/domain/seed/softwareDomain.js";
import * as cloud from "../src/domain/seed/cloudDomain.js";
import * as security from "../src/domain/seed/secDomain.js";
import { modernDomains } from "../src/domain/seed/modernDomains.js";
import { expansionDomains } from "../src/domain/seed/expansionDomains.js";
import * as ai from "../src/domain/seed/aiDomain.js";
import { SEED_ROUTE_METADATA, seedRouteMetadata } from "../src/domain/seed/routeMetadata.js";

const routes = [
  ...cs.learningPaths,
  ...database.learningPaths,
  ...devops.learningPaths,
  ...software.learningPaths,
  ...cloud.learningPaths,
  ...security.learningPaths,
  ...modernDomains.flatMap((domain) => domain.learningPaths),
  ...expansionDomains.flatMap((domain) => domain.learningPaths),
  ...ai.learningPaths,
];

describe("clasificación editorial de rutas seed", () => {
  it("clasifica exactamente todas las rutas distribuidas", () => {
    const slugs = routes.map((route) => route.slug).sort();
    expect(Object.keys(SEED_ROUTE_METADATA).sort()).toEqual(slugs);
    expect(routes.map((route) => seedRouteMetadata(route.slug))).toHaveLength(routes.length);
  });

  it("utiliza las cinco funciones editoriales y los tres niveles", () => {
    const metadata = Object.values(SEED_ROUTE_METADATA);
    expect(new Set(metadata.map((item) => item.type))).toEqual(new Set([
      "fundamentals", "main", "specialized", "cross-cutting", "practical-architectural",
    ]));
    expect(new Set(metadata.map((item) => item.difficulty))).toEqual(new Set([
      "beginner", "intermediate", "advanced",
    ]));
  });
});
