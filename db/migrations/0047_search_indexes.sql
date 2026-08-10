-- Search público sobre versiones vigentes; pg_trgm permite parciales sin full scans.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX concept_slug_trgm_idx ON concept USING gin (lower(slug) gin_trgm_ops);
CREATE INDEX concept_version_name_trgm_idx ON concept_version USING gin (lower(name) gin_trgm_ops) WHERE status = 'published';
CREATE INDEX concept_version_summary_trgm_idx ON concept_version USING gin (lower(coalesce(summary, '')) gin_trgm_ops) WHERE status = 'published';
CREATE INDEX concept_version_body_trgm_idx ON concept_version USING gin (lower(coalesce(body, '')) gin_trgm_ops) WHERE status = 'published';
CREATE INDEX concept_version_translation_name_trgm_idx ON concept_version_translation USING gin (lower(name) gin_trgm_ops) WHERE status IN ('published','manual','reviewed');
