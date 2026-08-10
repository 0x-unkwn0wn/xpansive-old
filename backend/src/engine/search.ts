import { sql, type Kysely } from "kysely";
import type { Database } from "../db/schema.js";
import type { SupportedLocale } from "../translation/locale.js";

export interface SearchResult {
  id: string; slug: string; title: string; summary: string | null; score: number;
  knowledgeSpace: { code: string; name: string };
  areas: Array<{ code: string; name: string }>;
  contentLocale: SupportedLocale; translationFallback: boolean;
}

export async function searchPublishedConcepts(db: Kysely<Database>, input: {
  q: string; locale: SupportedLocale; space?: string; domain?: string; limit: number; offset: number;
}): Promise<{ items: SearchResult[]; total: number; limit: number; offset: number }> {
  const result = await sql<SearchResult & { total_count: number }>`
    WITH candidates AS (
      SELECT c.id, c.slug,
        CASE WHEN ${input.locale} = 'en' AND cvt.status IN ('published','manual','reviewed') THEN cvt.name ELSE cv.name END AS title,
        CASE WHEN ${input.locale} = 'en' AND cvt.status IN ('published','manual','reviewed') THEN cvt.summary ELSE cv.summary END AS summary,
        ks.code AS "knowledgeSpaceCode", ks.name AS "knowledgeSpaceName",
        (${input.locale} = 'en' AND cvt.status IN ('published','manual','reviewed')) AS translated,
        greatest(
          similarity(lower(c.slug), lower(${input.q})) * 4,
          similarity(lower(cv.name), lower(${input.q})) * 5,
          coalesce((SELECT max(similarity(lower(a), lower(${input.q}))) FROM unnest(cv.aliases) a), 0) * 4,
          similarity(lower(coalesce(cv.summary,'')), lower(${input.q})) * 2,
          similarity(lower(coalesce(cv.body,'')), lower(${input.q})),
          similarity(lower(coalesce(cvt.name,'')), lower(${input.q})) * 5,
          similarity(lower(coalesce(cvt.summary,'')), lower(${input.q})) * 2
        ) AS score
      FROM concept c
      JOIN concept_head h ON h.concept_id = c.id
      JOIN concept_version cv ON cv.id = h.current_version_id AND cv.status = 'published'
      JOIN knowledge_space ks ON ks.id = c.knowledge_space_id
      LEFT JOIN concept_version_translation cvt ON cvt.concept_version_id = cv.id AND cvt.locale = ${input.locale}
      WHERE (${input.space ?? null}::text IS NULL OR ks.code = ${input.space ?? null})
        AND (${input.domain ?? null}::text IS NULL OR EXISTS (
          SELECT 1 FROM learning_path_block_concept lpbc
          JOIN learning_path_block lpb ON lpb.id = lpbc.learning_path_block_id
          JOIN learning_path_version lpv ON lpv.id = lpb.path_version_id
          JOIN learning_path_head lph ON lph.path_id = lpv.path_id AND lph.current_version_id = lpv.id
          JOIN learning_path lp ON lp.id = lpv.path_id JOIN domain d ON d.id = lp.domain_id
          WHERE lpbc.concept_id = c.id AND d.code = ${input.domain ?? null}
        ))
    ), matched AS (
      SELECT * FROM candidates WHERE score >= 0.08 OR lower(title) LIKE '%' || lower(${input.q}) || '%' OR lower(slug) LIKE '%' || lower(${input.q}) || '%'
    )
    SELECT m.id, m.slug, m.title, m.summary, round(m.score::numeric, 4)::float8 AS score,
      json_build_object('code', m."knowledgeSpaceCode", 'name', m."knowledgeSpaceName") AS "knowledgeSpace",
      coalesce((SELECT json_agg(DISTINCT jsonb_build_object('code', d.code, 'name', d.name)) FROM learning_path_block_concept lpbc JOIN learning_path_block lpb ON lpb.id=lpbc.learning_path_block_id JOIN learning_path_version lpv ON lpv.id=lpb.path_version_id JOIN learning_path_head lph ON lph.path_id=lpv.path_id AND lph.current_version_id=lpv.id JOIN learning_path lp ON lp.id=lpv.path_id JOIN domain d ON d.id=lp.domain_id WHERE lpbc.concept_id=m.id), '[]') AS areas,
      CASE WHEN m.translated THEN 'en' ELSE 'es' END AS "contentLocale", (${input.locale}='en' AND NOT m.translated) AS "translationFallback",
      count(*) OVER()::int AS total_count
    FROM matched m ORDER BY m.score DESC, m.slug ASC LIMIT ${input.limit} OFFSET ${input.offset}
  `.execute(db);
  return { items: result.rows.map(({ total_count: _total, ...row }) => row), total: result.rows[0]?.total_count ?? 0, limit: input.limit, offset: input.offset };
}
