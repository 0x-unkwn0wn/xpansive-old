-- ============================================================
-- PLATAFORMA DE CONOCIMIENTO — ESQUEMA v3
-- Cambios respecto a v2:
--  - relation_type y concept_kind son únicos POR DOMINIO (no globales)
--  - slug vive en la identidad del concepto (URLs estables entre versiones)
--  - learning_path_node tiene id propio (permite repetir un concepto en la ruta)
--  - proposal.payload es solo entrada efímera; nunca se lee como estado vigente
--  - nueva tabla concept_kind para clasificar conceptos (protocolo, algoritmo...)
-- ============================================================

-- ============================================
-- 1. DOMINIO Y USUARIOS
-- ============================================
CREATE TABLE domain (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code        TEXT NOT NULL UNIQUE,
    name        TEXT NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE app_user (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username    TEXT NOT NULL UNIQUE,
    email       TEXT NOT NULL UNIQUE,
    role        TEXT NOT NULL DEFAULT 'contributor'
                CHECK (role IN ('contributor','reviewer','admin')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================
-- 2. TIPOS DE RELACIÓN — únicos por dominio, inversa como FK
-- ============================================
CREATE TABLE relation_type (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain_id       UUID REFERENCES domain(id),   -- NULL = tipo genérico del motor (compartido por todos los dominios)
    code            TEXT NOT NULL,
    label           TEXT NOT NULL,
    inverse_type_id UUID REFERENCES relation_type(id),
    is_symmetric    BOOLEAN NOT NULL DEFAULT false,
    is_transitive   BOOLEAN NOT NULL DEFAULT false,
    allow_cycles    BOOLEAN NOT NULL DEFAULT false,
    cardinality     TEXT NOT NULL DEFAULT 'many-to-many'
                    CHECK (cardinality IN ('one-to-one','one-to-many','many-to-many')),
    CHECK (NOT is_symmetric OR inverse_type_id IS NULL OR inverse_type_id = id)
);

-- unicidad de "code" segmentada: por dominio si tiene dueño, global si es genérico (domain_id NULL)
CREATE UNIQUE INDEX uniq_relation_type_code_per_domain
    ON relation_type (domain_id, code) WHERE domain_id IS NOT NULL;
CREATE UNIQUE INDEX uniq_relation_type_code_generic
    ON relation_type (code) WHERE domain_id IS NULL;

CREATE OR REPLACE FUNCTION check_inverse_consistency() RETURNS trigger AS $$
DECLARE back_ref UUID;
BEGIN
    IF NEW.inverse_type_id IS NOT NULL AND NEW.inverse_type_id <> NEW.id THEN
        SELECT inverse_type_id INTO back_ref FROM relation_type WHERE id = NEW.inverse_type_id;
        IF back_ref IS NOT NULL AND back_ref <> NEW.id THEN
            RAISE EXCEPTION 'inverse_type_id inconsistente: % ya referencia otro tipo distinto', NEW.inverse_type_id;
        END IF;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_relation_type_inverse
AFTER INSERT OR UPDATE ON relation_type
FOR EACH ROW EXECUTE FUNCTION check_inverse_consistency();

-- ============================================
-- 3. CLASIFICACIÓN DE CONCEPTOS — igual patrón que relation_type
-- ============================================
CREATE TABLE concept_kind (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain_id   UUID REFERENCES domain(id),   -- NULL = clasificación genérica del motor
    code        TEXT NOT NULL,                -- "protocol", "algorithm", "tool", "language"...
    label       TEXT NOT NULL
);

CREATE UNIQUE INDEX uniq_concept_kind_code_per_domain
    ON concept_kind (domain_id, code) WHERE domain_id IS NOT NULL;
CREATE UNIQUE INDEX uniq_concept_kind_code_generic
    ON concept_kind (code) WHERE domain_id IS NULL;

-- ============================================
-- 4. CONCEPTOS — identidad (con slug estable) + versiones + head
-- ============================================
CREATE TABLE concept (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain_id   UUID NOT NULL REFERENCES domain(id),
    slug        TEXT NOT NULL,               -- fijo de por vida: es la URL pública (/cs/tcp)
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (domain_id, slug)
);

CREATE TABLE concept_version (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    concept_id    UUID NOT NULL REFERENCES concept(id),
    version_num   INT  NOT NULL CHECK (version_num > 0),
    kind_id       UUID REFERENCES concept_kind(id),   -- clasificación, puede corregirse por revisión
    name          TEXT NOT NULL,
    aliases       TEXT[] NOT NULL DEFAULT '{}',
    summary       TEXT,
    body          TEXT,
    status        TEXT NOT NULL DEFAULT 'draft'
                  CHECK (status IN ('draft','in_review','published','deprecated','rejected')),
    created_by    UUID NOT NULL REFERENCES app_user(id),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (concept_id, version_num),
    UNIQUE (concept_id, id),                 -- soporte de la FK compuesta de concept_head
    -- exigimos clasificación antes de publicar; en borrador puede quedar sin definir
    CHECK (status <> 'published' OR kind_id IS NOT NULL)
);

CREATE TABLE concept_head (
    concept_id          UUID PRIMARY KEY REFERENCES concept(id),
    current_version_id  UUID NOT NULL,
    FOREIGN KEY (concept_id, current_version_id)
        REFERENCES concept_version (concept_id, id)
);

-- coherencia: kind_id debe ser genérico o pertenecer al dominio del propio concepto
CREATE OR REPLACE FUNCTION check_concept_kind_domain() RETURNS trigger AS $$
DECLARE c_domain UUID; k_domain UUID;
BEGIN
    IF NEW.kind_id IS NULL THEN RETURN NEW; END IF;
    SELECT domain_id INTO c_domain FROM concept WHERE id = NEW.concept_id;
    SELECT domain_id INTO k_domain FROM concept_kind WHERE id = NEW.kind_id;
    IF k_domain IS NOT NULL AND k_domain <> c_domain THEN
        RAISE EXCEPTION 'concept_kind no pertenece al dominio del concepto';
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_concept_kind_domain
BEFORE INSERT OR UPDATE ON concept_version
FOR EACH ROW EXECUTE FUNCTION check_concept_kind_domain();

-- ============================================
-- 5. RELACIONES — identidad + versión + head
-- ============================================
CREATE TABLE relation (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE relation_version (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    relation_id         UUID NOT NULL REFERENCES relation(id),
    version_num         INT  NOT NULL CHECK (version_num > 0),
    source_concept_id   UUID NOT NULL REFERENCES concept(id),
    target_concept_id   UUID NOT NULL REFERENCES concept(id),
    relation_type_id    UUID NOT NULL REFERENCES relation_type(id),
    status              TEXT NOT NULL DEFAULT 'draft'
                        CHECK (status IN ('draft','in_review','published','deprecated','rejected')),
    created_by          UUID NOT NULL REFERENCES app_user(id),
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (source_concept_id <> target_concept_id),
    UNIQUE (relation_id, version_num),
    UNIQUE (relation_id, id)
);

CREATE UNIQUE INDEX uniq_published_relation
    ON relation_version (source_concept_id, target_concept_id, relation_type_id)
    WHERE status = 'published';

CREATE TABLE relation_head (
    relation_id         UUID PRIMARY KEY REFERENCES relation(id),
    current_version_id  UUID NOT NULL,
    FOREIGN KEY (relation_id, current_version_id)
        REFERENCES relation_version (relation_id, id)
);

CREATE OR REPLACE FUNCTION check_relation_domain() RETURNS trigger AS $$
DECLARE src_domain UUID; tgt_domain UUID; type_domain UUID;
BEGIN
    SELECT domain_id INTO src_domain FROM concept WHERE id = NEW.source_concept_id;
    SELECT domain_id INTO tgt_domain FROM concept WHERE id = NEW.target_concept_id;
    SELECT domain_id INTO type_domain FROM relation_type WHERE id = NEW.relation_type_id;
    IF src_domain IS DISTINCT FROM tgt_domain THEN
        RAISE EXCEPTION 'source y target pertenecen a dominios distintos';
    END IF;
    IF type_domain IS NOT NULL AND type_domain <> src_domain THEN
        RAISE EXCEPTION 'relation_type no pertenece al dominio de los conceptos';
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_relation_domain
BEFORE INSERT OR UPDATE ON relation_version
FOR EACH ROW EXECUTE FUNCTION check_relation_domain();

-- ============================================
-- 6. FUENTES Y EVIDENCIA (respaldan exactamente UNA versión)
-- ============================================
CREATE TABLE source (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title       TEXT NOT NULL,
    url         TEXT,
    citation    TEXT,
    source_type TEXT NOT NULL CHECK (source_type IN ('rfc','book','official_doc','paper','course','other')),
    CHECK (url IS NOT NULL OR citation IS NOT NULL)
);

CREATE TABLE evidence (
    id                    UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_id             UUID NOT NULL REFERENCES source(id),
    concept_version_id    UUID REFERENCES concept_version(id),
    relation_version_id   UUID REFERENCES relation_version(id),
    note                  TEXT,
    created_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK ( (concept_version_id IS NOT NULL)::int
          + (relation_version_id IS NOT NULL)::int = 1 )
);

-- ============================================
-- 7. RUTAS DE APRENDIZAJE — versionadas; nodos con id propio
-- ============================================
CREATE TABLE learning_path (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain_id   UUID NOT NULL REFERENCES domain(id),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE learning_path_version (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    path_id         UUID NOT NULL REFERENCES learning_path(id),
    version_num     INT  NOT NULL CHECK (version_num > 0),
    title           TEXT NOT NULL,
    audience        TEXT,
    auto_generated  BOOLEAN NOT NULL DEFAULT false,
    status          TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','in_review','published','deprecated')),
    created_by      UUID NOT NULL REFERENCES app_user(id),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (path_id, version_num),
    UNIQUE (path_id, id)
);

CREATE TABLE learning_path_head (
    path_id             UUID PRIMARY KEY REFERENCES learning_path(id),
    current_version_id  UUID NOT NULL,
    FOREIGN KEY (path_id, current_version_id)
        REFERENCES learning_path_version (path_id, id)
);

-- id propio: permite que el mismo concepto aparezca más de una vez en la ruta
-- (p. ej. "repasa TCP" al inicio como intro y de nuevo en un módulo avanzado)
CREATE TABLE learning_path_node (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    path_version_id  UUID NOT NULL REFERENCES learning_path_version(id),
    concept_id       UUID NOT NULL REFERENCES concept(id),
    position         INT  NOT NULL CHECK (position > 0),
    is_optional      BOOLEAN NOT NULL DEFAULT false,
    UNIQUE (path_version_id, position)      -- el orden sí es único; el concepto no
);

CREATE INDEX idx_learning_path_node_lookup ON learning_path_node (path_version_id, concept_id);

-- ============================================
-- 8. PROPUESTAS Y REVISIÓN
-- payload es una ENTRADA EFÍMERA: el diff que el autor propone.
-- No es fuente de verdad ni siquiera tras el merge — sirve solo para:
--   (a) generar la nueva fila de *_version al aprobarse, y
--   (b) auditoría/depuración de qué se pidió originalmente.
-- Ninguna consulta de "estado actual" debe leer proposal.payload;
-- el estado vigente vive siempre en *_head -> *_version.
-- ============================================
CREATE TABLE proposal (
    id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    author_id           UUID NOT NULL REFERENCES app_user(id),
    kind                TEXT NOT NULL CHECK (kind IN
                         ('create_concept','edit_concept','deprecate_concept',
                          'create_relation','edit_relation','deprecate_relation',
                          'create_path','edit_path')),
    payload             JSONB NOT NULL,     -- diff de entrada; se descarta como fuente de verdad tras el merge
    target_concept_id   UUID REFERENCES concept(id),
    target_relation_id  UUID REFERENCES relation(id),
    target_path_id      UUID REFERENCES learning_path(id),
    status              TEXT NOT NULL DEFAULT 'open'
                        CHECK (status IN ('open','validating','changes_requested',
                                           'approved','rejected','merged')),
    validation_report   JSONB,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (
      (kind LIKE '%concept%'  AND target_relation_id IS NULL AND target_path_id IS NULL)
      OR (kind LIKE '%relation%' AND target_concept_id IS NULL AND target_path_id IS NULL)
      OR (kind LIKE '%path%'     AND target_concept_id IS NULL AND target_relation_id IS NULL)
    )
);

CREATE TABLE review (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    proposal_id  UUID NOT NULL REFERENCES proposal(id),
    reviewer_id  UUID NOT NULL REFERENCES app_user(id),
    decision     TEXT NOT NULL CHECK (decision IN ('approve','request_changes','reject')),
    comment      TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (proposal_id, reviewer_id)
);

-- ============================================
-- 9. VERSIONADO DEL GRAFO: EVENTOS (fuente de verdad) + SNAPSHOTS (caché)
-- ============================================
CREATE TABLE graph_event (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain_id       UUID NOT NULL REFERENCES domain(id),
    event_seq       BIGINT NOT NULL,
    proposal_id     UUID NOT NULL REFERENCES proposal(id),
    entity_type     TEXT NOT NULL CHECK (entity_type IN ('concept','relation','learning_path')),
    entity_id       UUID NOT NULL,
    from_version_id UUID,
    to_version_id   UUID NOT NULL,
    occurred_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (domain_id, event_seq)
);

CREATE TABLE graph_snapshot (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    domain_id       UUID NOT NULL REFERENCES domain(id),
    up_to_event_seq BIGINT NOT NULL,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (domain_id, up_to_event_seq)
);

CREATE TABLE snapshot_concept_state (
    snapshot_id  UUID NOT NULL REFERENCES graph_snapshot(id),
    concept_id   UUID NOT NULL REFERENCES concept(id),
    version_id   UUID NOT NULL REFERENCES concept_version(id),
    PRIMARY KEY (snapshot_id, concept_id)
);

CREATE TABLE snapshot_relation_state (
    snapshot_id  UUID NOT NULL REFERENCES graph_snapshot(id),
    relation_id  UUID NOT NULL REFERENCES relation(id),
    version_id   UUID NOT NULL REFERENCES relation_version(id),
    PRIMARY KEY (snapshot_id, relation_id)
);

CREATE TABLE snapshot_path_state (
    snapshot_id  UUID NOT NULL REFERENCES graph_snapshot(id),
    path_id      UUID NOT NULL REFERENCES learning_path(id),
    version_id   UUID NOT NULL REFERENCES learning_path_version(id),
    PRIMARY KEY (snapshot_id, path_id)
);
