-- Traducciones derivadas de una version editorial inmutable. Las columnas
-- originales siguen siendo el espanol canonico y nunca las toca el traductor.
CREATE TABLE concept_version_translation (
    concept_version_id UUID NOT NULL REFERENCES concept_version(id) ON DELETE CASCADE,
    locale             TEXT NOT NULL CHECK (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
    name               TEXT NOT NULL,
    aliases            TEXT[] NOT NULL DEFAULT '{}',
    summary            TEXT,
    body               TEXT,
    status             TEXT NOT NULL DEFAULT 'published'
                       CHECK (status IN ('published','needs_review','manual')),
    source_hash        TEXT NOT NULL,
    translated_by      TEXT NOT NULL DEFAULT 'local',
    manually_edited    BOOLEAN NOT NULL DEFAULT false,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (concept_version_id, locale)
);

CREATE TABLE learning_path_version_translation (
    path_version_id    UUID NOT NULL REFERENCES learning_path_version(id) ON DELETE CASCADE,
    locale             TEXT NOT NULL CHECK (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
    title              TEXT NOT NULL,
    description        TEXT NOT NULL,
    prerequisites      TEXT[] NOT NULL DEFAULT '{}',
    learning_outcome   TEXT NOT NULL DEFAULT '',
    status             TEXT NOT NULL DEFAULT 'published'
                       CHECK (status IN ('published','needs_review','manual')),
    source_hash        TEXT NOT NULL,
    translated_by      TEXT NOT NULL DEFAULT 'local',
    manually_edited    BOOLEAN NOT NULL DEFAULT false,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (path_version_id, locale)
);

CREATE TABLE learning_path_block_translation (
    block_id    UUID NOT NULL REFERENCES learning_path_block(id) ON DELETE CASCADE,
    locale      TEXT NOT NULL CHECK (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
    title       TEXT NOT NULL,
    intro       TEXT NOT NULL,
    PRIMARY KEY (block_id, locale)
);

CREATE TABLE learning_path_block_concept_translation (
    block_concept_id UUID NOT NULL REFERENCES learning_path_block_concept(id) ON DELETE CASCADE,
    locale           TEXT NOT NULL CHECK (locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
    context          TEXT NOT NULL,
    PRIMARY KEY (block_concept_id, locale)
);

CREATE TABLE translation_job (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    target_type       TEXT NOT NULL CHECK (target_type IN ('concept','learning_path')),
    target_version_id UUID NOT NULL,
    source_locale     TEXT NOT NULL DEFAULT 'es',
    target_locale     TEXT NOT NULL DEFAULT 'en',
    status            TEXT NOT NULL DEFAULT 'pending'
                      CHECK (status IN ('pending','processing','completed','failed')),
    attempts          INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    available_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_error        TEXT,
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (target_type, target_version_id, target_locale)
);

CREATE INDEX idx_translation_job_ready
    ON translation_job (available_at, created_at) WHERE status = 'pending';

-- Traduce tambien lo que ya estaba publicado antes de esta migracion.
INSERT INTO translation_job (target_type, target_version_id)
SELECT 'concept', cv.id FROM concept_version cv
JOIN concept_head h ON h.current_version_id = cv.id;

INSERT INTO translation_job (target_type, target_version_id)
SELECT 'learning_path', lpv.id FROM learning_path_version lpv
JOIN learning_path_head h ON h.current_version_id = lpv.id;
