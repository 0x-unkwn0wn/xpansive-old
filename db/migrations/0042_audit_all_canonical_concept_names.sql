-- Auditoría integral de los encabezados del catálogo inglés. El slug es el
-- identificador editorial inglés; por eso constituye una fuente determinista
-- mejor que la salida libre de un traductor automático.
WITH canonical AS (
  SELECT h.current_version_id AS version_id,
    CASE c.slug
      WHEN 'acid' THEN 'ACID' WHEN 'api' THEN 'API' WHEN 'arp' THEN 'ARP'
      WHEN 'branch' THEN 'Git Branch'
      WHEN 'breadth-first-search' THEN 'Breadth-First Search (BFS)'
      WHEN 'c' THEN 'C' WHEN 'caching' THEN 'Cache' WHEN 'cgroups' THEN 'cgroups'
      WHEN 'consensus' THEN 'Distributed Consensus'
      WHEN 'cpu' THEN 'CPU' WHEN 'cpython' THEN 'CPython' WHEN 'css' THEN 'CSS'
      WHEN 'dag' THEN 'Directed Acyclic Graph (DAG)'
      WHEN 'dhcp' THEN 'DHCP' WHEN 'dns' THEN 'DNS'
      WHEN 'docker' THEN 'Docker' WHEN 'docker-compose' THEN 'Docker Compose'
      WHEN 'dockerfile' THEN 'Dockerfile' WHEN 'dom' THEN 'DOM' WHEN 'etl' THEN 'ETL'
      WHEN 'frame' THEN 'Network Frame' WHEN 'generative-ai' THEN 'Generative AI'
      WHEN 'git' THEN 'Git' WHEN 'html' THEN 'HTML' WHEN 'http' THEN 'HTTP'
      WHEN 'http-3' THEN 'HTTP/3' WHEN 'http-cache' THEN 'HTTP Cache'
      WHEN 'icmp' THEN 'ICMP' WHEN 'ip' THEN 'IP' WHEN 'ip-address' THEN 'IP Address'
      WHEN 'ipv4' THEN 'IPv4' WHEN 'ipv6' THEN 'IPv6' WHEN 'javascript' THEN 'JavaScript'
      WHEN 'kubernetes' THEN 'Kubernetes' WHEN 'kubernetes-pod' THEN 'Kubernetes Pod'
      WHEN 'kubernetes-service' THEN 'Kubernetes Service'
      WHEN 'merge' THEN 'Git Merge' WHEN 'mlops' THEN 'MLOps'
      WHEN 'namespace' THEN 'Linux Namespace' WHEN 'oauth-2' THEN 'OAuth 2.0'
      WHEN 'packet' THEN 'Network Packet' WHEN 'postgresql' THEN 'PostgreSQL'
      WHEN 'quic' THEN 'QUIC' WHEN 'rest' THEN 'REST'
      WHEN 'sha-1' THEN 'SHA-1' WHEN 'sha-256' THEN 'SHA-256' WHEN 'sql' THEN 'SQL'
      WHEN 'subnet' THEN 'IP Subnet' WHEN 'tcp' THEN 'TCP' WHEN 'terraform' THEN 'Terraform'
      WHEN 'tls' THEN 'TLS' WHEN 'tree-data-structure' THEN 'Tree' WHEN 'udp' THEN 'UDP'
      WHEN 'url' THEN 'URL' WHEN 'webhook' THEN 'Webhook' WHEN 'websocket' THEN 'WebSocket'
      WHEN 'x509-certificate' THEN 'X.509 Certificate'
      ELSE initcap(replace(c.slug, '-', ' '))
    END AS name
  FROM concept c JOIN concept_head h ON h.concept_id = c.id
)
UPDATE concept_version_translation t
SET name = canonical.name, updated_at = now()
FROM canonical
WHERE t.concept_version_id = canonical.version_id
  AND t.locale = 'en'
  AND t.status NOT IN ('manual', 'reviewed')
  AND NOT ('name' = ANY(t.manual_fields))
  AND t.name IS DISTINCT FROM canonical.name;

-- Falsos amigos y traducciones literales encontrados durante la revisión del
-- catálogo completo. `Nunca` hace que el validador bloquee futuras recaídas.
INSERT INTO translation_glossary
  (source_locale, target_locale, source_text, target_text, kind, note)
VALUES
  ('es','en','trama de red','network frame','term','Término de redes. Nunca network system.'),
  ('es','en','dirección ip','IP address','term','Término canónico. Nunca IP direction.'),
  ('es','en','direccion ip','IP address','term','Término canónico. Nunca IP direction.'),
  ('es','en','aprendizaje automático','machine learning','term','Disciplina informática. Nunca automatic learning.'),
  ('es','en','aprendizaje supervisado','supervised learning','term','Término de ML. Nunca overseen learning.'),
  ('es','en','hilo','thread','term','Unidad de ejecución. Nunca yarn.'),
  ('es','en','pila','stack','term','Estructura de datos. Nunca una traducción fonética.'),
  ('es','en','prueba unitaria','unit test','term','Término de testing. Nunca unitary test.'),
  ('es','en','renderizado','rendering','term','Término gráfico. Nunca surrender.'),
  ('es','en','cola','queue','term','Estructura de datos. Nunca conservar cola en inglés.'),
  ('es','en','paquete de red','network packet','term','Término de redes. Nunca network package.'),
  ('es','en','subred','subnet','term','Término de redes. Nunca delete.'),
  ('es','en','sistema de ejecución','runtime system','term','Término de runtime. Nunca implementation system.'),
  ('es','en','arquitectura dirigida por eventos','event-driven architecture','term','Nombre canónico. Nunca architecture led by events.'),
  ('es','en','interacción persona-computador','human-computer interaction','term','Disciplina HCI. Nunca personal-computer interaction.'),
  ('es','en','principio de mínimo privilegio','principle of least privilege','term','Término de seguridad. Nunca minimum privilege.'),
  ('es','en','mínimo privilegio','least privilege','term','Término de seguridad. Nunca minimum privilege.'),
  ('es','en','registro de eventos','log record','term','Término de observabilidad. Nunca registration of events.'),
  ('es','en','almacenamiento de objetos','object storage','term','Término cloud. Nunca storage of objects.'),
  ('es','en','condición de carrera','race condition','term','Término de concurrencia. Nunca career status.'),
  ('es','en','proxy inverso','reverse proxy','term','Término de redes. Nunca proxy inverse.'),
  ('es','en','versionado semántico','semantic versioning','term','Término canónico. Nunca semantic release.'),
  ('es','en','dependencia de software','software dependency','term','Término canónico. Nunca software unit.'),
  ('es','en','tipado estático','static typing','term','Término canónico. Nunca static type.'),
  ('es','en','procesamiento de flujos','stream processing','term','Término de datos. Nunca flow processing.'),
  ('es','en','generación aumentada por recuperación','retrieval-augmented generation','term','Término RAG. Nunca increased recovery generation.')
ON CONFLICT DO NOTHING;
