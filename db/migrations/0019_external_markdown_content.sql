-- Los cuerpos editoriales dejan de duplicarse dentro de cada versión. La base
-- conserva metadatos e integridad; el Markdown inmutable vive en ContentStore.
CREATE TABLE content_blob (
    hash            TEXT PRIMARY KEY CHECK (hash ~ '^[0-9a-f]{64}$'),
    storage_key     TEXT NOT NULL UNIQUE,
    media_type      TEXT NOT NULL DEFAULT 'text/markdown'
                    CHECK (media_type = 'text/markdown'),
    byte_size       BIGINT NOT NULL CHECK (byte_size >= 0),
    storage_backend TEXT NOT NULL DEFAULT 'filesystem'
                    CHECK (storage_backend IN ('filesystem')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE concept_version
    ADD COLUMN content_hash TEXT REFERENCES content_blob(hash);

CREATE INDEX idx_concept_version_content_hash
    ON concept_version(content_hash) WHERE content_hash IS NOT NULL;

COMMENT ON COLUMN concept_version.body IS
    'Compatibilidad para versiones anteriores a 0019; las nuevas usan content_hash.';
