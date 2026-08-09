-- Nombres canónicos de informática que un modelo pequeño tiende a traducir
-- literalmente. "Nunca" los convierte en restricciones bloqueantes: si el
-- proveedor no usa el término indicado, el resultado no puede publicarse.
INSERT INTO translation_glossary
  (source_locale, target_locale, source_text, target_text, kind, note)
VALUES
  ('es','en','recolección de basura','garbage collection','term','Término canónico de gestión de memoria. Nunca waste collection.'),
  ('es','en','recoleccion de basura','garbage collection','term','Término canónico de gestión de memoria. Nunca waste collection.'),
  ('es','en','recolector de basura','garbage collector','term','Componente de runtime. Nunca waste collector.'),
  ('es','en','búsqueda en anchura','breadth-first search','term','Algoritmo BFS. Nunca wide search.'),
  ('es','en','busqueda en anchura','breadth-first search','term','Algoritmo BFS. Nunca wide search.'),
  ('es','en','búsqueda en profundidad','depth-first search','term','Algoritmo DFS. Nunca deep search.'),
  ('es','en','busqueda en profundidad','depth-first search','term','Algoritmo DFS. Nunca deep search.'),
  ('es','en','tabla hash','hash table','term','Estructura de datos canónica. Nunca hash board.'),
  ('es','en','lista enlazada','linked list','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','cola de prioridad','priority queue','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','complejidad computacional','computational complexity','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','notación big o','big o notation','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','condición de carrera','race condition','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','llamada al sistema','system call','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','máquina virtual','virtual machine','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','memoria virtual','virtual memory','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','sistema de ficheros','file system','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','tipado dinámico','dynamic typing','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','tipado estático','static typing','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','árbol de sintaxis abstracta','abstract syntax tree','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','integración continua','continuous integration','term','Término canónico; nunca use una traducción literal.'),
  ('es','en','entrega continua','continuous delivery','term','Término canónico; nunca use una traducción literal.')
ON CONFLICT DO NOTHING;
