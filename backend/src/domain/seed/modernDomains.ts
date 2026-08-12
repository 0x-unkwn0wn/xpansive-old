import type { AreaSeedData } from "./seedDatabase.js";

/**
 * Cobertura panorámica de las ramas aplicadas que quedaban fuera del catálogo.
 * Cada área mantiene pocos conceptos nucleares y rutas que explican cómo se
 * encadenan; el objetivo es ofrecer un mapa general, no sustituir un manual.
 */
export const modernDomains: AreaSeedData[] = [
  {
    domainCode: "web-mobile",
    domainName: "Desarrollo web y móvil",
    domainDescription: "Interfaces, aplicaciones cliente y experiencias multiplataforma accesibles.",
    sources: [
      { key: "mdn-web", title: "MDN Web Docs: Web technology", url: "https://developer.mozilla.org/en-US/docs/Web", sourceType: "official_doc" },
      { key: "wcag", title: "Web Content Accessibility Guidelines (WCAG) 2.2", url: "https://www.w3.org/TR/WCAG22/", sourceType: "official_doc" },
      { key: "android", title: "Android Developers: App architecture", url: "https://developer.android.com/topic/architecture", sourceType: "official_doc" },
    ],
    concepts: [
      { slug: "html", name: "HTML", kind: "language", summary: "Lenguaje que describe la estructura y la semántica de un documento web.", body: "HTML organiza contenido mediante elementos con significado. Una estructura semántica ayuda al navegador, a buscadores y a tecnologías de asistencia; no debe usarse únicamente para decidir la apariencia.", sources: ["mdn-web"] },
      { slug: "css", name: "CSS", kind: "language", summary: "Lenguaje de estilos que controla presentación, adaptación y composición visual.", body: "CSS aplica reglas en cascada a un árbol de elementos. Sus sistemas de layout y media queries permiten separar contenido de presentación y adaptar la interfaz a distintos tamaños y preferencias.", sources: ["mdn-web"] },
      { slug: "javascript", name: "JavaScript", kind: "language", summary: "Lenguaje de programación principal de la plataforma web.", body: "JavaScript añade comportamiento al documento, consume APIs y coordina tareas asíncronas mediante el bucle de eventos. También se ejecuta fuera del navegador en servidores y herramientas.", sources: ["mdn-web"] },
      { slug: "dom", name: "DOM", kind: "abstract_concept", aliases: ["Document Object Model"], summary: "Representación programable en árbol de un documento.", body: "El DOM expone nodos, atributos y eventos para que un programa observe y modifique la interfaz. Sus cambios pueden provocar trabajo de estilo, layout y pintura en el navegador.", sources: ["mdn-web"] },
      { slug: "responsive-design", name: "Diseño adaptable", kind: "abstract_concept", aliases: ["Responsive design"], summary: "Diseño que se ajusta a capacidades y tamaños de pantalla diversos.", body: "El diseño adaptable combina layouts flexibles, medios escalables y consultas de características. Parte del contenido y de las tareas del usuario, no de una lista fija de dispositivos.", sources: ["mdn-web"] },
      { slug: "web-accessibility", name: "Accesibilidad web", kind: "abstract_concept", aliases: ["A11y"], summary: "Práctica de crear productos perceptibles y operables por personas diversas.", body: "La accesibilidad considera percepción, operación, comprensión y robustez. Semántica, teclado, contraste, texto alternativo y pruebas con ayudas técnicas forman parte de la calidad del producto.", sources: ["wcag"] },
      { slug: "single-page-application", name: "Aplicación de página única", kind: "abstract_concept", aliases: ["SPA"], summary: "Aplicación web que actualiza vistas en el cliente sin recargar cada documento.", body: "Una SPA mantiene navegación y estado principalmente en JavaScript y obtiene datos mediante APIs. Debe gestionar carga inicial, historial, errores, accesibilidad y sincronización con el servidor.", sources: ["mdn-web"] },
      { slug: "mobile-app", name: "Aplicación móvil", kind: "abstract_concept", summary: "Software diseñado para dispositivos móviles y su ciclo de vida.", body: "Una aplicación móvil integra interfaz táctil, almacenamiento, red, sensores y políticas de la plataforma. Debe tolerar interrupciones, conectividad variable y restricciones de energía y memoria.", sources: ["android"] },
      { slug: "offline-first", name: "Offline-first", kind: "abstract_concept", summary: "Enfoque que conserva funciones útiles sin conectividad continua.", body: "Offline-first trata el almacenamiento local como parte del diseño y sincroniza cuando vuelve la red. Exige modelar conflictos, frescura, reintentos e indicaciones claras del estado de sincronización.", sources: ["android"] },
    ],
    relations: [
      { source: "css", type: "uses", target: "html" }, { source: "javascript", type: "uses", target: "dom" },
      { source: "dom", type: "requires", target: "html" }, { source: "responsive-design", type: "uses", target: "css" },
      { source: "web-accessibility", type: "uses", target: "html" }, { source: "single-page-application", type: "uses", target: "javascript" },
      { source: "single-page-application", type: "uses", target: "api" }, { source: "offline-first", type: "part_of", target: "mobile-app" },
    ],
    learningPaths: [
      { slug: "fundamentos-del-frontend", title: "Fundamentos del frontend", description: "De un documento semántico a una interfaz interactiva, adaptable y accesible.", status: "published", blocks: [
        { title: "Estructurar contenido", intro: "La web empieza por un documento cuyo significado debe sobrevivir a cualquier presentación.", concepts: [{ slug: "html", role: "primary" }, { slug: "dom", role: "support" }] },
        { title: "Componer y adaptar", intro: "CSS convierte esa estructura en layouts capaces de responder al espacio disponible.", concepts: [{ slug: "css", role: "primary" }, { slug: "responsive-design", role: "primary" }] },
        { title: "Añadir comportamiento", intro: "JavaScript opera sobre el DOM y conecta la interfaz con servicios externos.", concepts: [{ slug: "javascript", role: "primary" }, { slug: "single-page-application", role: "support" }, { slug: "api", role: "support" }] },
        { title: "Diseñar para todas las personas", intro: "La accesibilidad es una propiedad transversal de estructura, estilo e interacción.", concepts: [{ slug: "web-accessibility", role: "primary" }, { slug: "html", role: "support" }] },
      ] },
      { slug: "aplicaciones-moviles-resilientes", title: "Aplicaciones móviles resilientes", description: "Arquitectura cliente para redes variables, datos locales y servicios remotos.", status: "published", blocks: [
        { title: "Entender el entorno móvil", intro: "El ciclo de vida, la energía y la interacción táctil cambian las decisiones del cliente.", concepts: [{ slug: "mobile-app", role: "primary" }, { slug: "responsive-design", role: "support" }] },
        { title: "Conectar servicios", intro: "Una API separa el cliente móvil del sistema que mantiene los datos compartidos.", concepts: [{ slug: "api", role: "primary" }, { slug: "http", role: "support" }] },
        { title: "Sobrevivir sin red", intro: "El almacenamiento local mantiene tareas útiles y obliga a hacer explícita la sincronización.", concepts: [{ slug: "offline-first", role: "primary" }, { slug: "mobile-app", role: "support" }] },
      ] },
      { slug: "de-documento-web-a-experiencia", title: "De documento web a experiencia interactiva", description: "Qué ocurre desde que llega HTML hasta que una interfaz responde y sigue siendo accesible.", status: "published", blocks: [
        { title: "Recibir una estructura", intro: "HTTP entrega un documento y HTML expresa su significado antes de que exista comportamiento de aplicación.", concepts: [{ slug: "http", role: "primary" }, { slug: "html", role: "primary" }] },
        { title: "Construir la representación", intro: "El navegador representa el documento como DOM; CSS usa esa estructura para calcular una presentación adaptable.", concepts: [{ slug: "dom", role: "primary" }, { slug: "css", role: "primary" }, { slug: "responsive-design", role: "support" }] },
        { title: "Reaccionar a la persona", intro: "JavaScript observa eventos y modifica el DOM. En una SPA, esa interacción también coordina navegación, estado y llamadas a servicios.", concepts: [{ slug: "javascript", role: "primary" }, { slug: "single-page-application", role: "primary" }, { slug: "api", role: "support" }] },
        { title: "Conservar significado y acceso", intro: "Cada actualización dinámica debe mantener semántica, foco y operación por teclado; la accesibilidad es una propiedad del flujo completo.", concepts: [{ slug: "web-accessibility", role: "primary" }, { slug: "dom", role: "support" }] },
      ] },
    ],
  },
  {
    domainCode: "data-ai",
    domainName: "Datos e inteligencia artificial",
    domainDescription: "Análisis, aprendizaje automático y sistemas de IA basados en datos evaluables.",
    sources: [
      { key: "nist-ai", title: "NIST AI Risk Management Framework 1.0", url: "https://www.nist.gov/itl/ai-risk-management-framework", sourceType: "official_doc" },
      { key: "sklearn", title: "scikit-learn User Guide", url: "https://scikit-learn.org/stable/user_guide.html", sourceType: "official_doc" },
      { key: "spark", title: "Apache Spark Documentation", url: "https://spark.apache.org/docs/latest/", sourceType: "official_doc" },
    ],
    concepts: [
      { slug: "data-analysis", name: "Análisis de datos", kind: "abstract_concept", summary: "Proceso de transformar datos en evidencia para responder preguntas.", body: "El análisis de datos combina formulación de preguntas, limpieza, exploración, modelado y comunicación. La interpretación depende del proceso que generó los datos y de sus sesgos y límites.", sources: ["sklearn"] },
      { slug: "data-pipeline", name: "Pipeline de datos", kind: "abstract_concept", summary: "Flujo reproducible que ingiere, transforma y entrega datos.", body: "Un pipeline coordina entradas, validaciones, transformaciones y destinos. Debe hacer visibles linaje, calidad, fallos y reejecuciones para que sus resultados puedan auditarse.", sources: ["spark"] },
      { slug: "data-warehouse", name: "Almacén de datos", kind: "abstract_concept", aliases: ["Data warehouse"], summary: "Sistema analítico que integra datos históricos para consulta.", body: "Un data warehouse organiza datos de múltiples fuentes con modelos estables para análisis. Se optimiza para lecturas agregadas y gobierno, no para sustituir las transacciones operativas.", sources: ["spark"] },
      { slug: "machine-learning", name: "Aprendizaje automático", kind: "abstract_concept", aliases: ["Machine learning", "ML"], summary: "Métodos que aprenden patrones de datos para predecir o decidir.", body: "El aprendizaje automático ajusta parámetros a ejemplos y evalúa el comportamiento en datos no usados para entrenar. Una métrica alta no garantiza utilidad, causalidad, equidad ni seguridad fuera de distribución.", sources: ["sklearn", "nist-ai"] },
      { slug: "supervised-learning", name: "Aprendizaje supervisado", kind: "abstract_concept", summary: "Aprendizaje a partir de ejemplos asociados a una etiqueta objetivo.", body: "En aprendizaje supervisado se estima una función desde variables de entrada a un objetivo. Clasificación y regresión son tareas comunes y requieren separar entrenamiento, validación y prueba.", sources: ["sklearn"] },
      { slug: "neural-network", name: "Red neuronal", kind: "abstract_concept", summary: "Modelo compuesto por capas de transformaciones parametrizadas.", body: "Una red neuronal aprende representaciones ajustando pesos con optimización basada en gradientes. Profundidad y escala aportan capacidad, pero aumentan coste, opacidad y dependencia de los datos.", sources: ["sklearn"] },
      { slug: "generative-ai", name: "IA generativa", kind: "abstract_concept", aliases: ["GenAI"], summary: "Modelos que generan contenido nuevo condicionado por entradas.", body: "La IA generativa estima distribuciones y produce texto, imágenes, audio u otros datos. Sus salidas son probabilísticas y requieren evaluación, controles de uso y verificación cuando afectan decisiones reales.", sources: ["nist-ai"] },
      { slug: "model-evaluation", name: "Evaluación de modelos", kind: "abstract_concept", summary: "Medición sistemática del rendimiento, robustez y riesgos de un modelo.", body: "Evaluar un modelo exige métricas vinculadas al uso, conjuntos representativos, líneas base y análisis de errores. En producción continúa con monitorización de deriva, coste y daño potencial.", sources: ["nist-ai", "sklearn"] },
      { slug: "mlops", name: "MLOps", kind: "abstract_concept", summary: "Prácticas para versionar, desplegar y operar modelos y datos.", body: "MLOps amplía la entrega de software con versionado de datos y modelos, experimentos reproducibles, validación y monitorización. Reconoce que el comportamiento puede degradarse aunque el código no cambie.", sources: ["nist-ai"] },
    ],
    relations: [
      { source: "data-analysis", type: "uses", target: "sql" }, { source: "data-pipeline", type: "uses", target: "data-warehouse" },
      { source: "machine-learning", type: "uses", target: "data-analysis" }, { source: "supervised-learning", type: "part_of", target: "machine-learning" },
      { source: "neural-network", type: "implements", target: "machine-learning" }, { source: "generative-ai", type: "uses", target: "neural-network" },
      { source: "model-evaluation", type: "requires", target: "machine-learning" }, { source: "mlops", type: "uses", target: "deployment-pipeline" },
      { source: "mlops", type: "uses", target: "model-evaluation" },
    ],
    learningPaths: [
      { slug: "de-datos-a-modelo", title: "De datos a modelo", description: "Una introducción al ciclo completo de un sistema predictivo.", status: "published", blocks: [
        { title: "Preparar evidencia", intro: "Antes del modelo hay preguntas, datos trazables y transformaciones reproducibles.", concepts: [{ slug: "data-analysis", role: "primary" }, { slug: "data-pipeline", role: "primary" }, { slug: "sql", role: "support" }] },
        { title: "Aprender de ejemplos", intro: "El aprendizaje supervisado convierte ejemplos etiquetados en una función predictiva.", concepts: [{ slug: "machine-learning", role: "primary" }, { slug: "supervised-learning", role: "primary" }] },
        { title: "Medir antes de confiar", intro: "Un modelo solo es útil frente a una métrica y población explícitas.", concepts: [{ slug: "model-evaluation", role: "primary" }, { slug: "machine-learning", role: "support" }] },
        { title: "Operar el ciclo", intro: "MLOps lleva datos, modelos y evaluación a un proceso repetible de producción.", concepts: [{ slug: "mlops", role: "primary" }, { slug: "deployment-pipeline", role: "support" }] },
      ] },
      { slug: "fundamentos-ia-generativa", title: "Fundamentos de IA generativa", description: "De redes neuronales a generación responsable y verificable.", status: "published", blocks: [
        { title: "Modelos de alta capacidad", intro: "Las redes neuronales aprenden representaciones mediante capas parametrizadas.", concepts: [{ slug: "neural-network", role: "primary" }, { slug: "machine-learning", role: "support" }] },
        { title: "Generar contenido", intro: "Los modelos generativos muestrean resultados y no consultan una fuente infalible.", concepts: [{ slug: "generative-ai", role: "primary" }, { slug: "neural-network", role: "support" }] },
        { title: "Evaluar utilidad y riesgo", intro: "Calidad, seguridad y adecuación necesitan pruebas ligadas al contexto real.", concepts: [{ slug: "model-evaluation", role: "primary" }, { slug: "generative-ai", role: "support" }] },
      ] },
      { slug: "del-almacen-al-analisis", title: "Del almacén al análisis", description: "Recorrido analítico desde datos operativos hasta evidencia consultable y gobernada.", status: "published", blocks: [
        { title: "Separar fuentes y análisis", intro: "Un pipeline extrae y transforma datos de distintas fuentes para usos analíticos con ritmos y modelos propios.", concepts: [{ slug: "data-pipeline", role: "primary" }] },
        { title: "Integrar historia", intro: "El almacén de datos reúne fuentes bajo modelos estables y conserva contexto temporal para comparar periodos.", concepts: [{ slug: "data-warehouse", role: "primary" }, { slug: "data-pipeline", role: "support" }] },
        { title: "Consultar de forma declarativa", intro: "SQL permite filtrar, relacionar y agregar el modelo analítico sin fijar el algoritmo físico de cada acceso.", concepts: [{ slug: "sql", role: "primary" }, { slug: "data-warehouse", role: "support" }] },
        { title: "Convertir resultados en evidencia", intro: "El análisis relaciona una pregunta con datos, transformaciones, supuestos y límites; el pipeline permite revisar cómo se produjo cada resultado.", concepts: [{ slug: "data-analysis", role: "primary" }, { slug: "data-pipeline", role: "support" }] },
      ] },
    ],
  },
  {
    domainCode: "distributed",
    domainName: "Sistemas distribuidos",
    domainDescription: "Coordinación, mensajería y resiliencia entre procesos y máquinas conectadas.",
    sources: [
      { key: "ddia", title: "Designing Data-Intensive Applications", citation: "Kleppmann, M. O'Reilly Media, 2017.", sourceType: "book" },
      { key: "raft", title: "In Search of an Understandable Consensus Algorithm", url: "https://raft.github.io/raft.pdf", sourceType: "paper" },
    ],
    concepts: [
      { slug: "distributed-system", name: "Sistema distribuido", kind: "abstract_concept", summary: "Sistema cuyos componentes cooperan mediante una red y fallan de forma independiente.", body: "Un sistema distribuido coordina procesos sin memoria ni reloj compartidos. La latencia variable y los fallos parciales obligan a diseñar protocolos, tiempos de espera, reintentos y observabilidad.", sources: ["ddia"] },
      { slug: "replication", name: "Replicación", kind: "abstract_concept", summary: "Mantenimiento de copias de datos o servicios en varios nodos.", body: "La replicación mejora disponibilidad, proximidad o capacidad de lectura, pero introduce retraso y coordinación. La política de escritura determina qué inconsistencias pueden observarse.", sources: ["ddia"] },
      { slug: "partitioning", name: "Particionado", kind: "abstract_concept", aliases: ["Sharding"], summary: "Distribución de un conjunto de datos entre varios nodos.", body: "El particionado asigna cada elemento a una parte para repartir capacidad. La clave elegida afecta equilibrio, consultas, transacciones y coste de mover datos.", sources: ["ddia"] },
      { slug: "consistency-model", name: "Modelo de consistencia", kind: "abstract_concept", summary: "Contrato sobre qué valores pueden observar lectores concurrentes.", body: "Un modelo de consistencia define garantías visibles, desde consistencia eventual hasta linealizabilidad. Garantías más fuertes simplifican razonamiento, pero suelen exigir más coordinación.", sources: ["ddia"] },
      { slug: "consensus", name: "Consenso distribuido", kind: "abstract_concept", summary: "Acuerdo entre nodos sobre una decisión pese a determinados fallos.", body: "El consenso permite elegir un líder o acordar un registro ordenado. Algoritmos como Raft especifican mayorías, términos y recuperación; no eliminan particiones ni hacen disponible toda operación.", sources: ["raft"] },
      { slug: "message-queue", name: "Cola de mensajes", kind: "abstract_concept", summary: "Canal persistente que desacopla productores y consumidores.", body: "Una cola conserva mensajes hasta que un consumidor los procesa. Entrega, orden, confirmación y reintentos deben combinarse con consumidores idempotentes.", sources: ["ddia"] },
      { slug: "event-driven-architecture", name: "Arquitectura dirigida por eventos", kind: "abstract_concept", aliases: ["EDA"], summary: "Arquitectura donde componentes publican y reaccionan a hechos.", body: "Los eventos representan hechos inmutables y permiten consumidores desacoplados. La evolución de esquemas, duplicados, orden y trazabilidad pasan a ser decisiones centrales.", sources: ["ddia"] },
      { slug: "idempotency", name: "Idempotencia", kind: "abstract_concept", summary: "Propiedad por la que repetir una operación no cambia su efecto final.", body: "La idempotencia hace seguros muchos reintentos mediante claves, deduplicación o asignaciones deterministas. No significa que cada ejecución produzca exactamente la misma respuesta interna.", sources: ["ddia"] },
      { slug: "caching", name: "Caché", kind: "abstract_concept", summary: "Copia temporal cercana que evita trabajo o acceso remoto repetido.", body: "Una caché reduce latencia y carga a cambio de posible obsolescencia. Invalidación, caducidad, claves y protección ante avalanchas forman parte del diseño.", sources: ["ddia"] },
    ],
    relations: [
      { source: "replication", type: "part_of", target: "distributed-system" }, { source: "partitioning", type: "part_of", target: "distributed-system" },
      { source: "replication", type: "uses", target: "consistency-model" }, { source: "consensus", type: "requires", target: "distributed-system" },
      { source: "event-driven-architecture", type: "uses", target: "message-queue" }, { source: "message-queue", type: "uses", target: "idempotency" },
      { source: "caching", type: "uses", target: "consistency-model" }, { source: "distributed-system", type: "uses", target: "tcp" },
    ],
    learningPaths: [
      { slug: "fundamentos-sistemas-distribuidos", title: "Fundamentos de sistemas distribuidos", description: "Datos repartidos, garantías explícitas y coordinación ante fallos parciales.", status: "published", blocks: [
        { title: "Aceptar fallos parciales", intro: "La red convierte retrasos y nodos inaccesibles en estados normales que deben modelarse.", concepts: [{ slug: "distributed-system", role: "primary" }, { slug: "tcp", role: "support" }] },
        { title: "Repartir datos", intro: "Replicación y particionado resuelven problemas distintos de capacidad y disponibilidad.", concepts: [{ slug: "replication", role: "primary" }, { slug: "partitioning", role: "primary" }] },
        { title: "Definir garantías", intro: "La consistencia aclara qué pueden asumir clientes cuando existen varias copias.", concepts: [{ slug: "consistency-model", role: "primary" }, { slug: "replication", role: "support" }] },
        { title: "Acordar decisiones", intro: "El consenso coordina decisiones que no pueden resolverse con una copia cualquiera.", concepts: [{ slug: "consensus", role: "primary" }, { slug: "distributed-system", role: "support" }] },
      ] },
      { slug: "procesamiento-asincrono", title: "Procesamiento asíncrono fiable", description: "Eventos, colas, reintentos e idempotencia en servicios desacoplados.", status: "published", blocks: [
        { title: "Desacoplar con mensajes", intro: "La cola separa los ritmos y la disponibilidad de productor y consumidor.", concepts: [{ slug: "message-queue", role: "primary" }, { slug: "event-driven-architecture", role: "primary" }] },
        { title: "Tolerar duplicados", intro: "Los reintentos son inevitables; la idempotencia evita convertirlos en efectos repetidos.", concepts: [{ slug: "idempotency", role: "primary" }, { slug: "message-queue", role: "support" }] },
        { title: "Observar el flujo", intro: "Trazas, métricas y logs permiten seguir trabajo que cruza varios procesos.", concepts: [{ slug: "distributed-trace", role: "primary" }, { slug: "observability", role: "support" }] },
      ] },
      { slug: "servir-datos-con-baja-latencia", title: "Servir datos distribuidos con baja latencia", description: "Cachés, réplicas y particiones como decisiones conectadas de rendimiento y consistencia.", status: "published", blocks: [
        { title: "Partir del coste de la red", intro: "Un sistema distribuido paga latencia por cada acceso remoto y debe convivir con respuestas retrasadas o ausentes.", concepts: [{ slug: "distributed-system", role: "primary" }, { slug: "tcp", role: "support" }] },
        { title: "Acercar copias", intro: "La caché evita trabajo repetido y la replicación acerca datos o capacidad de lectura, pero ambas permiten observar copias desactualizadas.", concepts: [{ slug: "caching", role: "primary" }, { slug: "replication", role: "primary" }] },
        { title: "Expresar la frescura prometida", intro: "El modelo de consistencia convierte la frescura y el orden observables en un contrato, en vez de dejarlos como una consecuencia accidental.", concepts: [{ slug: "consistency-model", role: "primary" }, { slug: "caching", role: "support" }] },
        { title: "Escalar el conjunto de datos", intro: "Particionar distribuye el conjunto de datos; la elección de clave y la colocación de cachés deben evitar concentrar toda la carga en una sola parte.", concepts: [{ slug: "partitioning", role: "primary" }, { slug: "caching", role: "support" }] },
      ] },
    ],
  },
  {
    domainCode: "human-computing",
    domainName: "Computación interactiva y física",
    domainDescription: "Experiencia de usuario, gráficos, videojuegos, sistemas embebidos e Internet de las cosas.",
    sources: [
      { key: "hci", title: "Interaction Design: Beyond Human-Computer Interaction", citation: "Preece, Rogers & Sharp. Wiley, 2019.", sourceType: "book" },
      { key: "webgl", title: "WebGL Specification", url: "https://registry.khronos.org/webgl/specs/latest/2.0/", sourceType: "official_doc" },
      { key: "iot", title: "NISTIR 8259: Foundational Cybersecurity Activities for IoT Device Manufacturers", url: "https://csrc.nist.gov/publications/detail/nistir/8259/final", sourceType: "official_doc" },
    ],
    concepts: [
      { slug: "human-computer-interaction", name: "Interacción persona-computador", kind: "abstract_concept", aliases: ["HCI", "IPO"], summary: "Disciplina que estudia el diseño y uso de sistemas interactivos.", body: "HCI combina informática, diseño y ciencias humanas para entender tareas, contextos y consecuencias. Evalúa sistemas con evidencia sobre personas, no solo con corrección técnica.", sources: ["hci"] },
      { slug: "user-experience", name: "Experiencia de usuario", kind: "abstract_concept", aliases: ["UX"], summary: "Percepciones y respuestas de una persona al usar un producto o servicio.", body: "La experiencia de usuario abarca utilidad, usabilidad, accesibilidad, confianza y emoción a lo largo del recorrido. No se reduce a la apariencia de una pantalla.", sources: ["hci"] },
      { slug: "usability-testing", name: "Prueba de usabilidad", kind: "abstract_concept", summary: "Evaluación observacional de personas realizando tareas con un sistema.", body: "Una prueba de usabilidad observa éxito, errores, tiempo y comprensión en tareas representativas. Pocos participantes pueden descubrir problemas graves, pero no sustituyen investigación cuantitativa cuando se necesita estimar prevalencia.", sources: ["hci"] },
      { slug: "computer-graphics", name: "Gráficos por computador", kind: "abstract_concept", summary: "Generación y manipulación computacional de imágenes.", body: "Los gráficos por computador modelan geometría, materiales, cámaras, iluminación y rasterización o trazado de rayos. Las GPU paralelizan gran parte del proceso para producir imágenes interactivas.", sources: ["webgl"] },
      { slug: "graphics-scene", name: "Escena gráfica", kind: "abstract_concept", summary: "Representación organizada de los objetos, cámaras, luces y transformaciones que intervienen en una imagen.", body: "Una escena gráfica describe qué debe representarse y cómo se sitúan sus elementos antes de producir píxeles. Puede organizarse como un grafo para propagar transformaciones y agrupar objetos, pero su estructura lógica no determina por sí sola el orden óptimo de renderizado.", sources: ["webgl"] },
      { slug: "graphics-geometry", name: "Geometría gráfica", kind: "abstract_concept", summary: "Datos matemáticos que describen formas mediante posiciones, primitivas y atributos asociados.", body: "La geometría representa superficies con vértices, índices, normales y otros atributos que el pipeline transforma. La elección de primitivas, precisión y nivel de detalle condiciona memoria, coste de procesamiento y calidad visual.", sources: ["webgl"] },
      { slug: "shader", name: "Shader", kind: "abstract_concept", summary: "Programa ejecutado por etapas del pipeline gráfico para transformar vértices o calcular fragmentos.", body: "Un shader procesa en paralelo datos de geometría y píxeles usando entradas, recursos y parámetros explícitos. Su ejecución masiva favorece operaciones uniformes, mientras divergencia, accesos a memoria y precisión influyen en el rendimiento y el resultado visual.", sources: ["webgl"] },
      { slug: "rasterization", name: "Rasterización", kind: "algorithm", summary: "Conversión de primitivas geométricas proyectadas en fragmentos candidatos para los píxeles de una imagen.", body: "La rasterización determina qué muestras cubre cada triángulo y genera valores interpolados para etapas posteriores. Es eficiente para imágenes interactivas, pero visibilidad, profundidad y sombreado requieren operaciones adicionales dentro del pipeline.", sources: ["webgl"] },
      { slug: "rendering-pipeline", name: "Pipeline de renderizado", kind: "abstract_concept", summary: "Etapas que transforman una escena en píxeles.", body: "El pipeline transforma vértices, ensambla primitivas, rasteriza y calcula fragmentos. Sus espacios de coordenadas y estados explican buena parte del rendimiento y de los defectos visuales.", sources: ["webgl"] },
      { slug: "game-loop", name: "Bucle de juego", kind: "abstract_concept", summary: "Ciclo que procesa entrada, actualiza estado y presenta cada fotograma.", body: "El bucle de juego coordina simulación y renderizado bajo un presupuesto temporal. Separar paso de simulación y frecuencia de presentación ayuda a mantener comportamiento estable.", sources: ["webgl"] },
      { slug: "embedded-system", name: "Sistema embebido", kind: "abstract_concept", summary: "Computador integrado que cumple una función específica con recursos limitados.", body: "Un sistema embebido combina software y hardware bajo restricciones de tiempo, memoria, energía y fiabilidad. Puede interactuar directamente con sensores y actuadores.", sources: ["iot"] },
      { slug: "real-time-system", name: "Sistema de tiempo real", kind: "abstract_concept", summary: "Sistema cuya corrección incluye cumplir plazos temporales.", body: "En tiempo real importa tanto el resultado como cuándo llega. Planificación, prioridades e interrupciones se diseñan según el daño de incumplir un plazo, no según velocidad media.", sources: ["iot"] },
      { slug: "internet-of-things", name: "Internet de las cosas", kind: "abstract_concept", aliases: ["IoT"], summary: "Red de dispositivos físicos que miden, actúan y comunican datos.", body: "IoT conecta dispositivos embebidos con servicios locales o remotos. Identidad, actualizaciones, mínimos privilegios y soporte durante todo el ciclo de vida son esenciales porque el dispositivo afecta al mundo físico.", sources: ["iot"] },
    ],
    relations: [
      { source: "user-experience", type: "part_of", target: "human-computer-interaction" }, { source: "usability-testing", type: "uses", target: "user-experience" },
      { source: "web-accessibility", type: "part_of", target: "user-experience" }, { source: "rendering-pipeline", type: "part_of", target: "computer-graphics" },
      { source: "graphics-scene", type: "part_of", target: "computer-graphics" },
      { source: "computer-graphics", type: "uses", target: "graphics-geometry" },
      { source: "computer-graphics", type: "uses", target: "shader" },
      { source: "graphics-geometry", type: "part_of", target: "graphics-scene" },
      { source: "shader", type: "part_of", target: "rendering-pipeline" },
      { source: "rasterization", type: "part_of", target: "rendering-pipeline" },
      { source: "rendering-pipeline", type: "uses", target: "graphics-geometry" },
      { source: "rasterization", type: "uses", target: "graphics-geometry" },
      { source: "game-loop", type: "uses", target: "computer-graphics" },
      { source: "game-loop", type: "uses", target: "rendering-pipeline" }, { source: "real-time-system", type: "part_of", target: "embedded-system" },
      { source: "internet-of-things", type: "uses", target: "embedded-system" }, { source: "internet-of-things", type: "uses", target: "tls" },
    ],
    learningPaths: [
      { slug: "de-la-escena-al-pixel", title: "De la escena al píxel", description: "Cómo geometría, shaders y rasterización cooperan para producir una imagen interactiva.", status: "published", blocks: [
        { title: "Organizar el mundo visible", intro: "La escena reúne objetos, cámaras y transformaciones antes de decidir cómo dibujarlos.", concepts: [{ slug: "computer-graphics", role: "primary" }, { slug: "graphics-scene", role: "primary" }] },
        { title: "Representar formas", intro: "La geometría convierte superficies en datos de vértices y primitivas consumibles por el pipeline.", concepts: [{ slug: "graphics-geometry", role: "primary" }, { slug: "rendering-pipeline", role: "support" }] },
        { title: "Programar transformaciones y color", intro: "Los shaders ejecutan cálculos paralelos sobre vértices y fragmentos con recursos explícitos.", concepts: [{ slug: "shader", role: "primary" }, { slug: "rendering-pipeline", role: "support" }] },
        { title: "Convertir primitivas en muestras", intro: "La rasterización determina qué fragmentos produce la geometría proyectada antes del sombreado final.", concepts: [{ slug: "rasterization", role: "primary" }, { slug: "graphics-geometry", role: "support" }, { slug: "game-loop", role: "support" }] },
      ] },
      { slug: "disenar-productos-usables", title: "Diseñar productos usables", description: "Del contexto humano a una interfaz accesible evaluada con tareas reales.", status: "published", blocks: [
        { title: "Entender personas y contexto", intro: "La interacción empieza por tareas, capacidades y entorno, no por componentes visuales.", concepts: [{ slug: "human-computer-interaction", role: "primary" }, { slug: "user-experience", role: "primary" }] },
        { title: "Incluir capacidades diversas", intro: "La accesibilidad convierte diversidad perceptiva y motora en requisitos concretos.", concepts: [{ slug: "web-accessibility", role: "primary" }, { slug: "user-experience", role: "support" }] },
        { title: "Observar el uso", intro: "Una prueba con tareas revela obstáculos que una revisión interna no puede anticipar.", concepts: [{ slug: "usability-testing", role: "primary" }, { slug: "user-experience", role: "support" }] },
      ] },
      { slug: "del-hardware-al-iot", title: "Del hardware al IoT", description: "Sistemas físicos conectados con restricciones temporales y seguridad de ciclo de vida.", status: "published", blocks: [
        { title: "Trabajar con restricciones", intro: "Los sistemas embebidos acercan el programa al hardware y hacen visibles límites de memoria y energía.", concepts: [{ slug: "embedded-system", role: "primary" }, { slug: "c", role: "support" }] },
        { title: "Cumplir plazos", intro: "Tiempo real define corrección mediante límites temporales, no simplemente mediante rapidez.", concepts: [{ slug: "real-time-system", role: "primary" }, { slug: "embedded-system", role: "support" }] },
        { title: "Conectar el mundo físico", intro: "IoT añade red, identidad, actualizaciones y una superficie de riesgo persistente.", concepts: [{ slug: "internet-of-things", role: "primary" }, { slug: "tls", role: "support" }] },
      ] },
      { slug: "fundamentos-graficos-interactivos", title: "Fundamentos de gráficos interactivos", description: "Cómo una escena y una simulación terminan convertidas en fotogramas.", status: "published", blocks: [
        { title: "Construir una imagen", intro: "Los gráficos convierten modelos matemáticos de escena en una imagen observable.", concepts: [{ slug: "computer-graphics", role: "primary" }, { slug: "rendering-pipeline", role: "primary" }] },
        { title: "Actualizar en tiempo", intro: "El bucle coordina entradas, simulación y presentación dentro del presupuesto de cada fotograma.", concepts: [{ slug: "game-loop", role: "primary" }, { slug: "rendering-pipeline", role: "support" }] },
      ] },
    ],
  },
];
