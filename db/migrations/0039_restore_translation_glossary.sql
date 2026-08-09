-- Restaura la configuración editorial que versiones antiguas de resetContent
-- podían truncar después de aplicar 0038. Los resets futuros la preservan.
INSERT INTO translation_glossary
  (source_locale, target_locale, source_text, target_text, kind, note)
SELECT 'es', 'en', lower(term), term, 'protected', 'Nombre técnico que debe conservarse.'
FROM (VALUES
  ('HTTP'), ('HTTP/1.1'), ('HTTP/2'), ('HTTP/3'), ('HTTPS'), ('QUIC'),
  ('TCP'), ('UDP'), ('IP'), ('IPv4'), ('IPv6'), ('DNS'), ('TLS'), ('SSH'),
  ('API'), ('REST'), ('JSON'), ('XML'), ('HTML'), ('CSS'), ('SQL'),
  ('Docker'), ('Kubernetes'), ('Git'), ('GitHub'), ('PostgreSQL'),
  ('CPU'), ('GPU'), ('RAM'), ('RFC'), ('URL'), ('URI'), ('UUID'),
  ('CORS'), ('CSRF'), ('XSS'), ('JWT'), ('OAuth')
) AS protected(term)
ON CONFLICT DO NOTHING;

INSERT INTO translation_glossary
  (source_locale, target_locale, source_text, target_text, kind, note)
VALUES
  ('es', 'en', 'petición', 'request', 'term', 'En protocolos y APIs: nunca petition.'),
  ('es', 'en', 'peticion', 'request', 'term', 'En protocolos y APIs: nunca petition.'),
  ('es', 'en', 'solicitud', 'request', 'term', 'En protocolos y APIs: nunca petition.'),
  ('es', 'en', 'respuesta', 'response', 'term', NULL),
  ('es', 'en', 'paquete', 'packet', 'term', 'En redes; package solo en gestión de dependencias.'),
  ('es', 'en', 'sin estado', 'stateless', 'term', NULL),
  ('es', 'en', 'con estado', 'stateful', 'term', NULL),
  ('es', 'en', 'código de estado', 'status code', 'term', NULL),
  ('es', 'en', 'codigo de estado', 'status code', 'term', NULL),
  ('es', 'en', 'cabecera', 'header', 'term', NULL),
  ('es', 'en', 'conexiones persistentes', 'persistent connections', 'term', NULL),
  ('es', 'en', 'multiplexado', 'multiplexing', 'term', NULL),
  ('es', 'en', 'capa de transporte', 'transport layer', 'term', NULL),
  ('es', 'en', 'capa de aplicación', 'application layer', 'term', NULL),
  ('es', 'en', 'memoria caché', 'cache', 'term', NULL),
  ('es', 'en', 'enrutamiento', 'routing', 'term', NULL),
  ('es', 'en', 'encaminamiento', 'routing', 'term', NULL),
  ('es', 'en', 'llamada al sistema', 'system call', 'term', NULL),
  ('es', 'en', 'hilo', 'thread', 'term', NULL),
  ('es', 'en', 'interbloqueo', 'deadlock', 'term', NULL),
  ('es', 'en', 'clave primaria', 'primary key', 'term', NULL),
  ('es', 'en', 'clave foránea', 'foreign key', 'term', NULL),
  ('es', 'en', 'ruta de aprendizaje', 'learning path', 'term', NULL),
  ('es', 'en', 'espacio de conocimiento', 'knowledge space', 'term', NULL)
ON CONFLICT DO NOTHING;
