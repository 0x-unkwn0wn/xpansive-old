import type { SeedConcept, SeedLearningPath, SeedRelation, SeedSource } from "./csDomain.js";

export const domainCode = "db";
export const domainName = "Bases de datos";
export const domainDescription =
  "Modelado, consulta, almacenamiento y consistencia de datos estructurados.";

export const sources: SeedSource[] = [
  { key: "sql-standard", title: "ISO/IEC 9075:2023 — Database languages SQL", citation: "ISO/IEC 9075:2023.", sourceType: "other" },
  { key: "postgres-tutorial", title: "PostgreSQL Documentation: The SQL Language", url: "https://www.postgresql.org/docs/current/tutorial-sql.html", sourceType: "official_doc" },
  { key: "postgres-ddl", title: "PostgreSQL Documentation: Data Definition", url: "https://www.postgresql.org/docs/current/ddl.html", sourceType: "official_doc" },
  { key: "postgres-indexes", title: "PostgreSQL Documentation: Indexes", url: "https://www.postgresql.org/docs/current/indexes.html", sourceType: "official_doc" },
  { key: "postgres-transactions", title: "PostgreSQL Documentation: Transactions", url: "https://www.postgresql.org/docs/current/tutorial-transactions.html", sourceType: "official_doc" },
  { key: "gray-reuter", title: "Transaction Processing: Concepts and Techniques", citation: "Gray, J. y Reuter, A. Morgan Kaufmann, 1992.", sourceType: "book" },
];

export const concepts: SeedConcept[] = [
  {
    slug: "relational-database", name: "Base de datos relacional", kind: "abstract_concept",
    aliases: ["RDB"], summary: "Base de datos que organiza la información mediante relaciones representadas habitualmente como tablas.",
    body: "Una base de datos relacional representa hechos mediante relaciones con atributos y tuplas. Un esquema define su estructura y restricciones, mientras el sistema gestor se ocupa de consultar, modificar y conservar los datos. El modelo separa la representación lógica de decisiones físicas como archivos e índices.",
    sources: ["sql-standard"],
  },
  {
    slug: "sql", name: "SQL", kind: "language", aliases: ["Structured Query Language"],
    summary: "Lenguaje declarativo para definir, consultar y modificar datos relacionales.",
    body: "SQL expresa el resultado deseado sin fijar un algoritmo concreto de acceso. Incluye operaciones para definir esquemas, consultar relaciones, modificar filas y controlar transacciones. Cada sistema implementa un dialecto, por lo que el estándar y las extensiones del producto deben distinguirse.",
    sources: ["sql-standard", "postgres-tutorial"],
  },
  {
    slug: "database-table", name: "Tabla", kind: "abstract_concept", aliases: ["Tabla relacional"],
    summary: "Estructura lógica que organiza valores en filas y columnas sometidas a un esquema.",
    body: "Una tabla materializa una relación mediante filas y columnas. Las columnas declaran tipos y restricciones; cada fila representa una ocurrencia compatible con ese esquema. Una tabla no determina por sí sola el orden físico ni el método usado para localizar sus filas.",
    sources: ["postgres-ddl"],
  },
  {
    slug: "primary-key", name: "Clave primaria", kind: "abstract_concept",
    summary: "Restricción que identifica de forma única cada fila de una tabla.",
    body: "Una clave primaria selecciona una o varias columnas cuyos valores identifican cada fila y no pueden ser nulos. Además de expresar identidad lógica, suele crear una estructura de acceso única. Otras tablas pueden referenciarla mediante claves foráneas para mantener integridad referencial.",
    sources: ["postgres-ddl"],
  },
  {
    slug: "foreign-key", name: "Clave foránea", kind: "abstract_concept",
    aliases: ["FK", "Llave foránea"], summary: "Restricción que vincula una o varias columnas de una tabla con la clave de otra tabla para preservar la integridad referencial entre ellas.",
    body: "Una clave foránea vincula una o varias columnas de una tabla con la clave primaria o una restricción única de otra tabla, que puede ser la misma. El sistema impide insertar un valor que no exista ya en la tabla referenciada, y aplica una acción definida -restringir, propagar o anular- cuando esa fila referenciada se actualiza o se elimina. La restricción hace verificable una relación entre tablas que, sin ella, dependería solo de la disciplina de quien escribe.",
    sources: ["postgres-ddl"],
  },
  {
    slug: "database-index", name: "Índice de base de datos", kind: "abstract_concept", aliases: ["Índice"],
    summary: "Estructura auxiliar que acelera determinados accesos a costa de espacio y trabajo de mantenimiento.",
    body: "Un índice conserva una organización adicional derivada de una o más columnas. El optimizador puede usarla para evitar examinar todas las filas, pero cada escritura debe mantenerla y no toda consulta se beneficia de ella. Su utilidad depende del operador, la distribución de datos y el coste estimado.",
    sources: ["postgres-indexes"],
  },
  {
    slug: "database-transaction", name: "Transacción", kind: "abstract_concept",
    summary: "Unidad de trabajo cuyos cambios se confirman o se deshacen conjuntamente.",
    body: "Una transacción agrupa operaciones bajo una frontera de confirmación. Si se confirma, sus efectos pasan a ser duraderos; si se aborta, no deben quedar aplicados parcialmente. El aislamiento regula qué efectos intermedios pueden observar otras transacciones concurrentes.",
    sources: ["postgres-transactions", "gray-reuter"],
  },
  {
    slug: "acid", name: "ACID", kind: "abstract_concept",
    aliases: ["Atomicidad, consistencia, aislamiento y durabilidad"],
    summary: "Conjunto de propiedades usadas para razonar sobre la ejecución fiable de transacciones.",
    body: "ACID reúne atomicidad, consistencia, aislamiento y durabilidad. La atomicidad evita resultados parciales; la consistencia preserva las reglas declaradas; el aislamiento limita interferencias concurrentes; y la durabilidad conserva cambios confirmados frente a fallos. No prescribe un único mecanismo de implementación.",
    sources: ["gray-reuter"],
  },
  {
    slug: "postgresql", name: "PostgreSQL", kind: "tool", aliases: ["Postgres"],
    summary: "Sistema gestor de bases de datos relacional y objeto-relacional de código abierto.",
    body: "PostgreSQL implementa SQL, transacciones, restricciones, índices y un optimizador de consultas dentro de un servidor extensible. Es una implementación concreta, no sinónimo del modelo relacional ni del lenguaje SQL, y añade tipos, operadores y capacidades propias.",
    sources: ["postgres-tutorial"],
  },
];

export const relations: SeedRelation[] = [
  { source: "sql", type: "uses", target: "relational-database" },
  { source: "relational-database", type: "uses", target: "database-table" },
  { source: "database-table", type: "uses", target: "primary-key" },
  { source: "database-table", type: "uses", target: "foreign-key" },
  { source: "foreign-key", type: "requires", target: "primary-key" },
  { source: "database-index", type: "uses", target: "database-table" },
  { source: "database-transaction", type: "implements", target: "acid" },
  { source: "postgresql", type: "implements", target: "sql" },
  { source: "postgresql", type: "uses", target: "database-index" },
  { source: "postgresql", type: "implements", target: "database-transaction" },
];

export const learningPaths: SeedLearningPath[] = [
  {
    slug: "fundamentos-bases-de-datos", title: "Fundamentos de bases de datos",
    description: "Del modelo relacional a tablas, claves, consultas e índices.", status: "published",
    blocks: [
      { title: "Pensar en relaciones", intro: "Antes de elegir un producto conviene separar el modelo lógico de su implementación. La base relacional presenta los datos como relaciones y la tabla les da una forma operativa reconocible.", concepts: [{ slug: "relational-database", role: "primary" }, { slug: "database-table", role: "primary" }] },
      { title: "Dar identidad a las filas", intro: "Una colección de filas necesita una identidad estable para poder ser referenciada y protegida contra duplicados. La clave primaria introduce esa restricción dentro del esquema.", concepts: [{ slug: "primary-key", role: "primary" }, { slug: "foreign-key", role: "support" }, { slug: "database-table", role: "support" }] },
      { title: "Expresar consultas", intro: "Con la estructura definida, SQL permite describir qué datos se quieren obtener o modificar sin fijar el recorrido físico que debe seguir el motor.", concepts: [{ slug: "sql", role: "primary" }, { slug: "relational-database", role: "support" }] },
      { title: "Acelerar accesos", intro: "El índice conecta la consulta lógica con una decisión física: puede reducir el trabajo de lectura, pero añade espacio y coste a cada escritura.", concepts: [{ slug: "database-index", role: "primary" }, { slug: "database-table", role: "support" }, { slug: "sql", role: "support" }] },
    ],
  },
  {
    slug: "de-consulta-a-transaccion", title: "De una consulta a una transacción",
    description: "Cómo PostgreSQL interpreta SQL y protege una unidad de trabajo mediante transacciones y ACID.", status: "published",
    blocks: [
      { title: "Separar lenguaje y motor", intro: "SQL declara una operación y PostgreSQL es el sistema concreto que debe analizarla, planificarla y ejecutarla. Distinguirlos evita confundir el estándar con un producto.", concepts: [{ slug: "sql", role: "primary" }, { slug: "postgresql", role: "primary" }] },
      { title: "Localizar los datos", intro: "El motor puede recorrer una tabla o aprovechar un índice según el coste estimado. Abrir ambas estructuras permite entender por qué la misma consulta admite planes distintos.", concepts: [{ slug: "database-table", role: "primary" }, { slug: "database-index", role: "primary" }, { slug: "postgresql", role: "support" }] },
      { title: "Delimitar el trabajo", intro: "Una transacción establece qué operaciones deben confirmarse o deshacerse como una unidad, incluso cuando varias sesiones actúan a la vez.", concepts: [{ slug: "database-transaction", role: "primary" }, { slug: "postgresql", role: "support" }] },
      { title: "Razonar sobre las garantías", intro: "ACID da vocabulario preciso para evaluar fallos, concurrencia y persistencia sin reducir una transacción a una simple pareja de comandos de inicio y confirmación.", concepts: [{ slug: "acid", role: "primary" }, { slug: "database-transaction", role: "primary" }] },
    ],
  },
  {
    slug: "persistencia-fiable-para-un-backend", title: "Persistencia fiable para un backend",
    description: "Del contrato de una API al almacenamiento relacional, con identidad, atomicidad y accesos eficientes.", status: "published",
    blocks: [
      { title: "Convertir operaciones en datos", intro: "La base relacional conserva el estado más allá de cada proceso. SQL expresa las lecturas y escrituras sin confundir esas operaciones con la organización física de los datos.", concepts: [{ slug: "relational-database", role: "primary" }, { slug: "sql", role: "primary" }] },
      { title: "Preservar identidad e integridad", intro: "Las tablas estructuran el estado y las claves primarias mantienen una identidad estable que otras operaciones pueden referenciar sin ambigüedad.", concepts: [{ slug: "database-table", role: "primary" }, { slug: "primary-key", role: "primary" }] },
      { title: "Hacer atómica una operación", intro: "Una sola acción de negocio puede requerir varias escrituras. La transacción y sus propiedades ACID permiten tratarlas como una unidad ante concurrencia o fallo.", concepts: [{ slug: "database-transaction", role: "primary" }, { slug: "acid", role: "primary" }] },
      { title: "Sostener el acceso", intro: "Cuando crecen los datos, los índices reducen determinados recorridos a cambio de trabajo adicional al escribir. PostgreSQL materializa estas decisiones en un motor concreto.", concepts: [{ slug: "database-index", role: "primary" }, { slug: "postgresql", role: "primary" }] },
    ],
  },
];
