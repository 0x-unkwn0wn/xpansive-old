# Ontologías por espacio

Desde la migración 0054, `knowledge_space` es la frontera ontológica de Xpansive.
El núcleo conserva conceptos, relaciones, áreas y rutas, pero no define el
vocabulario de una disciplina.

## Cambios compatibles

- Los tipos históricos se asignan a `computer-science` sin cambiar IDs, códigos,
  relaciones ni URLs.
- `relation_type` se identifica por `(knowledge_space_id, code)`, incluye
  descripción y estado activo, y conserva la política estructural existente.
- `semantic_group` es una categoría extensible. Los análisis consumen sus flags
  abstractos (`in_dependencies`, `in_learning`, `in_similarity`) y no nombres de
  relaciones.
- `GET /relation-types?knowledgeSpace=...` descubre el vocabulario activo. Sin el
  parámetro se mantiene el listado agregado por compatibilidad.
- `xpansive.get_space` devuelve en una llamada el espacio, sus áreas y su
  ontología activa para que un agente pueda cachear el esquema.
- El mapa solicita los tipos del espacio activo y decide estilo/layout mediante
  metadatos; no contiene listas de relaciones de Computer Science.
- Administración permite crear, editar, reordenar y activar/desactivar el
  vocabulario del espacio. Desactivar conserva relaciones y versiones históricas.

## Rutas

El orden de bloques y elementos continúa siendo la representación sencilla y
compatible. `learning_path_edge` añade, de manera opcional, secuencia explícita,
prerrequisitos y alternativas entre usos de conceptos. Una ruta lineal no
necesita crear ninguna arista.
El editor de rutas expone esta capa detrás de “Estructura avanzada”, usando
selectores de origen, destino y clase de conexión en vez de exigir manipular JSON.

## Añadir una disciplina

Se crean datos para el espacio, áreas, tipos de relación, conceptos, relaciones
y rutas. No es necesario modificar el motor. El fixture de desarrollo
`multidisciplinaryFixtures.ts` documenta ejemplos mínimos de Matemáticas,
Historia, Biología y Filosofía; son datos de stress, no ontología del core.

Las relaciones entre espacios están prohibidas actualmente. Tanto sus extremos
como el tipo deben pertenecer al mismo espacio. Las áreas siguen siendo vistas:
un concepto puede aparecer en cualquier número de rutas/áreas sin duplicarse.
