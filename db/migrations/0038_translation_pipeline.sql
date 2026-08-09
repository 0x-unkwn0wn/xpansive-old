-- 0038 — El traductor pasa de motor de frases sueltas a pipeline con contexto.
--
-- CAUSA RAIZ DE LA MALA CALIDAD, para que no se vuelva a intentar arreglar por
-- el mismo sitio: `TranslationProvider.translate(text, source, target)` no tiene
-- ningun canal por el que pasar contexto. Todo lo que `buildTranslationInstructions`
-- construia —system prompt, entityType, field, style, glosario, pistas— se
-- calculaba y SE TIRABA antes de llegar a LibreTranslate, que es un motor NMT
-- generico de frase aislada. De ahi «paquete» -> «package» y «peticion» -> algo
-- que no es «request»: sin saber que el texto habla de HTTP no hay forma de
-- desambiguar, y las migraciones 0032 a 0036 lo intentaron una frase cada vez.
--
-- Esta migracion no traduce nada. Prepara los datos que el pipeline necesita:
-- glosario con ambito, terminos protegidos, memoria de traduccion, estado
-- `reviewed`, marcas de calidad y observabilidad del job.

-- ---------------------------------------------------------------------------
-- 1. Glosario con ambito (global / espacio / dominio) y terminos protegidos.
-- ---------------------------------------------------------------------------
--
-- La PK (source_locale, target_locale, source_text) impedia que el mismo termino
-- existiera a la vez en global y en un dominio, que es justo lo que el ambito
-- viene a permitir. Se sustituye por una clave subrogada mas dos indices unicos
-- parciales: uno para las entradas globales y otro para las de ambito. Partir el
-- indice en dos evita tener que inventarse un UUID centinela para «sin ambito».

ALTER TABLE translation_glossary
  ADD COLUMN scope_type TEXT NOT NULL DEFAULT 'global'
    CHECK (scope_type IN ('global', 'space', 'domain')),
  ADD COLUMN scope_id UUID,
  ADD COLUMN kind TEXT NOT NULL DEFAULT 'term'
    CHECK (kind IN ('term', 'protected')),
  ADD COLUMN note TEXT;

-- Un ambito sin identificador, o un identificador sin ambito, dejaria entradas
-- que no se pueden resolver contra ningun espacio ni dominio.
ALTER TABLE translation_glossary
  ADD CONSTRAINT glossary_scope_consistent CHECK (
    (scope_type = 'global' AND scope_id IS NULL)
    OR (scope_type <> 'global' AND scope_id IS NOT NULL)
  );

-- Un termino protegido se conserva tal cual: HTTP es HTTP en los dos idiomas.
-- La comparacion ignora mayusculas porque `source_text` esta normalizado en
-- minusculas para la busqueda mientras que `target_text` guarda la grafia
-- canonica, que es justo la que hay que exigirle a la traduccion.
ALTER TABLE translation_glossary
  ADD CONSTRAINT glossary_protected_is_identity CHECK (
    kind <> 'protected' OR lower(source_text) = lower(target_text)
  );

-- La busqueda del glosario compara en minusculas. Guardarlo ya normalizado evita
-- que dos filas que solo difieren en mayusculas se consideren distintas al
-- insertar y luego iguales al leer.
DELETE FROM translation_glossary AS duplicate
 USING translation_glossary AS keeper
 WHERE lower(duplicate.source_text) = lower(keeper.source_text)
   AND duplicate.source_locale = keeper.source_locale
   AND duplicate.target_locale = keeper.target_locale
   AND duplicate.source_text > keeper.source_text;

UPDATE translation_glossary
   SET source_text = lower(source_text)
 WHERE source_text <> lower(source_text);

ALTER TABLE translation_glossary DROP CONSTRAINT translation_glossary_pkey;
ALTER TABLE translation_glossary ADD COLUMN id UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE translation_glossary ADD PRIMARY KEY (id);

CREATE UNIQUE INDEX uniq_glossary_global
  ON translation_glossary (source_locale, target_locale, source_text)
  WHERE scope_id IS NULL;

CREATE UNIQUE INDEX uniq_glossary_scoped
  ON translation_glossary (source_locale, target_locale, scope_id, source_text)
  WHERE scope_id IS NOT NULL;

CREATE INDEX idx_glossary_lookup
  ON translation_glossary (source_locale, target_locale, kind);

-- ---------------------------------------------------------------------------
-- 2. Memoria de traduccion.
-- ---------------------------------------------------------------------------
--
-- NO es un gestor de traducciones: es una tabla de expresiones ya traducidas por
-- una persona, para reutilizarlas exactas y para enseñarle al modelo unas pocas
-- como referencia. Solo entra lo revisado o corregido a mano; lo generado no se
-- guarda aqui, porque entonces la memoria propagaria sus propios errores.

CREATE TABLE translation_memory (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    source_locale TEXT NOT NULL CHECK (source_locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
    target_locale TEXT NOT NULL CHECK (target_locale ~ '^[a-z]{2}(-[A-Z]{2})?$'),
    field         TEXT NOT NULL,
    source_text   TEXT NOT NULL CHECK (length(source_text) BETWEEN 1 AND 2000),
    target_text   TEXT NOT NULL CHECK (length(target_text) BETWEEN 1 AND 2000),
    -- sha256 del texto normalizado: la busqueda exacta no puede depender de
    -- espacios ni de mayusculas, y un indice sobre el texto entero seria enorme.
    source_hash   TEXT NOT NULL,
    scope_type    TEXT NOT NULL DEFAULT 'global'
                  CHECK (scope_type IN ('global', 'space', 'domain')),
    scope_id      UUID,
    status        TEXT NOT NULL DEFAULT 'manual'
                  CHECK (status IN ('manual', 'reviewed')),
    created_by    UUID REFERENCES app_user(id),
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT memory_scope_consistent CHECK (
      (scope_type = 'global' AND scope_id IS NULL)
      OR (scope_type <> 'global' AND scope_id IS NOT NULL)
    )
);

CREATE UNIQUE INDEX uniq_translation_memory
  ON translation_memory (source_locale, target_locale, source_hash);

CREATE INDEX idx_translation_memory_field
  ON translation_memory (source_locale, target_locale, field);

-- ---------------------------------------------------------------------------
-- 3. Estado `reviewed` y marcas de calidad en las traducciones.
-- ---------------------------------------------------------------------------
--
-- Los estados quedan en cinco y ninguno es redundante:
--   published     — generada automaticamente y sin hallazgos: es la vigente.
--   needs_review  — generada, pero la validacion determinista encontro algo.
--   manual        — corregida por una persona. El worker no la pisa.
--   reviewed      — generada y confirmada por una persona. El worker no la pisa.
--   (failed)      — no es un estado de la traduccion sino del job: cuando el
--                   proveedor falla no se escribe contenido, asi que no hay fila
--                   que marcar. Vive en translation_job.status.

ALTER TABLE concept_version_translation DROP CONSTRAINT concept_version_translation_status_check;
ALTER TABLE concept_version_translation
  ADD CONSTRAINT concept_version_translation_status_check
  CHECK (status IN ('published', 'needs_review', 'manual', 'reviewed'));

ALTER TABLE learning_path_version_translation DROP CONSTRAINT learning_path_version_translation_status_check;
ALTER TABLE learning_path_version_translation
  ADD CONSTRAINT learning_path_version_translation_status_check
  CHECK (status IN ('published', 'needs_review', 'manual', 'reviewed'));

-- Por que la validacion marco `needs_review`. Sin esto, `needs_review` obliga a
-- releer el texto entero para adivinar que se le objeto.
ALTER TABLE concept_version_translation
  ADD COLUMN quality_flags TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE learning_path_version_translation
  ADD COLUMN quality_flags TEXT[] NOT NULL DEFAULT '{}';

-- ---------------------------------------------------------------------------
-- 4. Observabilidad del job.
-- ---------------------------------------------------------------------------

ALTER TABLE translation_job
  ADD COLUMN provider      TEXT,
  ADD COLUMN model         TEXT,
  ADD COLUMN input_tokens  INTEGER CHECK (input_tokens >= 0),
  ADD COLUMN output_tokens INTEGER CHECK (output_tokens >= 0),
  ADD COLUMN duration_ms   INTEGER CHECK (duration_ms >= 0),
  ADD COLUMN finished_at   TIMESTAMPTZ;

-- ---------------------------------------------------------------------------
-- 5. Terminos protegidos y glosario inicial de informatica.
-- ---------------------------------------------------------------------------
--
-- Deliberadamente PEQUEÑO. El glosario es una ayuda contextual para desambiguar,
-- no un diccionario: cada entrada que se añade es una decision editorial que
-- vera todo el catalogo, y una lista larga encarece cada peticion sin mejorar
-- nada. Se amplia cuando una correccion humana demuestre que hace falta.

-- 5a. Terminos protegidos: no se traducen nunca, en ningun sentido.
INSERT INTO translation_glossary (source_locale, target_locale, source_text, target_text, kind, note)
SELECT 'es', 'en', lower(term), term, 'protected', 'Nombre propio de tecnologia, protocolo o API.'
  FROM (VALUES
    ('HTTP'), ('HTTP/1.1'), ('HTTP/2'), ('HTTP/3'), ('HTTPS'),
    ('QUIC'), ('TCP'), ('UDP'), ('IP'), ('IPv4'), ('IPv6'),
    ('DNS'), ('TLS'), ('SSL'), ('SSH'), ('FTP'), ('SMTP'), ('BGP'), ('ICMP'), ('ARP'),
    ('API'), ('REST'), ('gRPC'), ('JSON'), ('XML'), ('YAML'), ('HTML'), ('CSS'),
    ('SQL'), ('NoSQL'), ('ACID'), ('CAP'),
    ('POSIX'), ('Linux'), ('Unix'), ('Windows'), ('macOS'), ('Android'),
    ('Docker'), ('Kubernetes'), ('Git'), ('GitHub'), ('nginx'), ('PostgreSQL'), ('Redis'),
    ('CPU'), ('GPU'), ('RAM'), ('DMA'), ('MMU'), ('RFC'), ('URL'), ('URI'), ('UUID'),
    ('CDN'), ('CORS'), ('CSRF'), ('XSS'), ('JWT'), ('OAuth'), ('SAML'), ('LDAP'),
    ('CI'), ('CD'), ('SDK'), ('CLI'), ('GUI'), ('IDE'), ('ORM'), ('MVC')
  ) AS protected(term)
ON CONFLICT DO NOTHING;

-- 5b. Terminologia ES -> EN. Sustituye a las entradas sueltas que las
-- migraciones 0026 y 0032-0036 fueron acumulando frase a frase.
INSERT INTO translation_glossary (source_locale, target_locale, source_text, target_text, kind, note)
VALUES
  ('es', 'en', 'paquete',             'packet',        'term', 'En redes es packet, NUNCA package. En gestion de dependencias si es package: el contexto decide.'),
  ('es', 'en', 'flujo',               'stream',        'term', 'stream en HTTP/2, HTTP/3 y E/S; flow solo en control de flujo o flujo de datos abstracto.'),
  ('es', 'en', 'petición',            'request',       'term', NULL),
  ('es', 'en', 'peticion',            'request',       'term', NULL),
  ('es', 'en', 'solicitud',           'request',       'term', 'Nunca "petition".'),
  ('es', 'en', 'respuesta',           'response',      'term', NULL),
  ('es', 'en', 'código de estado',    'status code',   'term', NULL),
  ('es', 'en', 'codigo de estado',    'status code',   'term', NULL),
  ('es', 'en', 'cabecera',            'header field',  'term', 'header field cuando es un campo concreto; header para la seccion completa.'),
  ('es', 'en', 'método',              'method',        'term', 'Metodo de peticion HTTP: request method.'),
  ('es', 'en', 'metodo',              'method',        'term', NULL),
  ('es', 'en', 'llamada al sistema',  'system call',   'term', NULL),
  ('es', 'en', 'hilo',                'thread',        'term', NULL),
  ('es', 'en', 'socket',              'socket',        'term', NULL),
  ('es', 'en', 'resolutor',           'resolver',      'term', 'El componente DNS es un resolver.'),
  ('es', 'en', 'multiplexado',        'multiplexing',  'term', NULL),
  ('es', 'en', 'sin estado',          'stateless',     'term', NULL),
  ('es', 'en', 'con estado',          'stateful',      'term', NULL),
  ('es', 'en', 'conexiones persistentes', 'persistent connections', 'term', NULL),
  ('es', 'en', 'capa de transporte',  'transport layer', 'term', NULL),
  ('es', 'en', 'capa de aplicación',  'application layer', 'term', NULL),
  ('es', 'en', 'marco',               'frame',         'term', 'frame en protocolos; framework solo si el original dice framework.'),
  ('es', 'en', 'enrutamiento',        'routing',       'term', NULL),
  ('es', 'en', 'encaminamiento',      'routing',       'term', NULL),
  ('es', 'en', 'memoria caché',       'cache',         'term', NULL),
  ('es', 'en', 'memoria cache',       'cache',         'term', NULL),
  ('es', 'en', 'planificador',        'scheduler',     'term', NULL),
  ('es', 'en', 'núcleo',              'kernel',        'term', 'kernel cuando habla del sistema operativo; core para un nucleo de CPU.'),
  ('es', 'en', 'nucleo',              'kernel',        'term', NULL),
  ('es', 'en', 'controlador',         'driver',        'term', 'driver de dispositivo; controller en MVC o en hardware de red.'),
  ('es', 'en', 'proceso',             'process',       'term', NULL),
  ('es', 'en', 'concurrencia',        'concurrency',   'term', NULL),
  ('es', 'en', 'bloqueo',             'lock',          'term', 'lock cuando es exclusion mutua; blocking cuando es una espera.'),
  ('es', 'en', 'interbloqueo',        'deadlock',      'term', NULL),
  ('es', 'en', 'consulta',            'query',         'term', NULL),
  ('es', 'en', 'índice',              'index',         'term', NULL),
  ('es', 'en', 'indice',              'index',         'term', NULL),
  ('es', 'en', 'clave primaria',      'primary key',   'term', NULL),
  ('es', 'en', 'clave ajena',         'foreign key',   'term', NULL),
  ('es', 'en', 'clave foránea',       'foreign key',   'term', NULL),
  ('es', 'en', 'ruta de aprendizaje', 'learning path', 'term', NULL),
  ('es', 'en', 'espacio de conocimiento', 'knowledge space', 'term', NULL)
ON CONFLICT DO NOTHING;

-- Las entradas heredadas que eran frases de un texto concreto, no terminologia,
-- se retiran: aplicadas como sustitucion en cualquier otro parrafo producian
-- exactamente los calcos que esta migracion viene a arreglar.
DELETE FROM translation_glossary
 WHERE scope_id IS NULL
   AND kind = 'term'
   AND source_text IN (
     'por si sola', 'por encima', 'se interpreta por si sola',
     'servidores y caches intermedias', 'estado de sesion', 'caches'
   );
