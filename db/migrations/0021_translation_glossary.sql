CREATE TABLE translation_glossary (
    source_locale TEXT NOT NULL,
    target_locale TEXT NOT NULL,
    source_text   TEXT NOT NULL,
    target_text   TEXT NOT NULL,
    updated_by    UUID REFERENCES app_user(id),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (source_locale, target_locale, source_text)
);
