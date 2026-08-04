import type { AreaSeedData } from "./seedDatabase.js";

/** Segunda capa del catálogo: fundamentos que dan profundidad al mapa general. */
export const expansionDomains: AreaSeedData[] = [
  {
    domainCode: "sec", domainName: "Ciberseguridad",
    domainDescription: "Protección de sistemas, identidades, aplicaciones y operaciones frente a amenazas.",
    sources: [
      { key: "nist-csf", title: "NIST Cybersecurity Framework 2.0", url: "https://www.nist.gov/cyberframework", sourceType: "official_doc" },
      { key: "owasp-top10", title: "OWASP Top 10", url: "https://owasp.org/www-project-top-ten/", sourceType: "official_doc" },
      { key: "oauth", title: "RFC 6749: The OAuth 2.0 Authorization Framework", url: "https://www.rfc-editor.org/rfc/rfc6749", sourceType: "rfc" },
      { key: "nist-ir", title: "NIST SP 800-61: Computer Security Incident Handling Guide", url: "https://csrc.nist.gov/publications/detail/sp/800-61/rev-2/final", sourceType: "official_doc" },
    ],
    concepts: [
      { slug: "security-risk", name: "Riesgo de seguridad", kind: "abstract_concept", summary: "Posibilidad de que una amenaza explote una vulnerabilidad y produzca impacto.", body: "El riesgo combina probabilidad, exposición e impacto sobre objetivos del sistema. Gestionarlo exige identificar activos, amenazas y controles, aceptar incertidumbre y revisar el resultado cuando cambia el contexto.", sources: ["nist-csf"] },
      { slug: "threat-modeling", name: "Modelado de amenazas", kind: "abstract_concept", summary: "Análisis estructurado de qué proteger, de quién y mediante qué controles.", body: "El modelado de amenazas delimita activos, fronteras de confianza, flujos y posibles abusos antes de elegir mitigaciones. Se mantiene junto al diseño porque una arquitectura nueva cambia también la superficie de ataque.", sources: ["nist-csf"] },
      { slug: "attack-surface", name: "Superficie de ataque", kind: "abstract_concept", summary: "Conjunto de puntos por los que un adversario puede intentar afectar un sistema.", body: "Incluye interfaces, identidades, dependencias, datos y operaciones expuestas. Reducirla significa retirar capacidades innecesarias, endurecer las restantes y observar intentos de abuso.", sources: ["nist-csf"] },
      { slug: "least-privilege", name: "Mínimo privilegio", kind: "abstract_concept", summary: "Principio de conceder solo los permisos necesarios durante el tiempo necesario.", body: "El mínimo privilegio limita el alcance de errores y compromisos. Requiere permisos específicos, elevación controlada, caducidad y revisión periódica en lugar de cuentas compartidas o acceso permanente.", sources: ["nist-csf"] },
      { slug: "authentication", name: "Autenticación", kind: "abstract_concept", summary: "Proceso de comprobar la identidad declarada por una entidad.", body: "La autenticación usa factores, credenciales o claves para aportar confianza sobre una identidad. Debe resistir robo, repetición, recuperación abusiva y enumeración de cuentas.", sources: ["nist-csf"] },
      { slug: "authorization", name: "Autorización", kind: "abstract_concept", summary: "Decisión sobre si una identidad puede realizar una acción sobre un recurso.", body: "La autorización evalúa identidad, acción, recurso y contexto contra una política. Debe aplicarse en el servidor en cada operación sensible, aunque la interfaz oculte controles.", sources: ["nist-csf"] },
      { slug: "multi-factor-authentication", name: "Autenticación multifactor", kind: "abstract_concept", aliases: ["MFA"], summary: "Autenticación que combina pruebas de categorías independientes.", body: "MFA reduce el valor de una contraseña robada al exigir otro factor. La resistencia depende del método y de proteger también recuperación, enrolamiento y cambio de dispositivo.", sources: ["nist-csf"] },
      { slug: "oauth-2", name: "OAuth 2.0", kind: "protocol", summary: "Marco de autorización delegada mediante tokens de acceso limitados.", body: "OAuth permite que un cliente obtenga acceso limitado sin recibir las credenciales del propietario. Flujos, redirect URIs, estado y PKCE deben elegirse según el tipo de cliente y amenaza.", sources: ["oauth"] },
      { slug: "injection", name: "Inyección", kind: "abstract_concept", summary: "Vulnerabilidad donde datos no confiables alteran la interpretación de una instrucción.", body: "La inyección aparece cuando datos y código comparten un canal sin separación segura. Consultas parametrizadas, APIs estructuradas y validación contextual evitan construir instrucciones mediante concatenación.", sources: ["owasp-top10"] },
      { slug: "cross-site-scripting", name: "Cross-site scripting", kind: "abstract_concept", aliases: ["XSS"], summary: "Ejecución de contenido activo no confiable en el origen web de una aplicación.", body: "XSS permite que datos controlados se interpreten como código en el navegador. El escape contextual, plantillas seguras y políticas de contenido reducen el riesgo.", sources: ["owasp-top10"] },
      { slug: "software-supply-chain", name: "Cadena de suministro de software", kind: "abstract_concept", summary: "Personas, herramientas y dependencias que intervienen en producir y distribuir software.", body: "La cadena incluye código, paquetes, compiladores, pipelines, registros y firmas. Protegerla exige procedencia verificable, mínimos permisos, revisión de dependencias y artefactos inmutables.", sources: ["nist-csf"] },
      { slug: "incident-response", name: "Respuesta a incidentes", kind: "abstract_concept", summary: "Proceso coordinado para detectar, contener, erradicar y recuperar de un incidente.", body: "La respuesta prepara responsabilidades y evidencias antes del incidente, limita el daño durante él y transforma lo aprendido en controles. Una recuperación rápida no sustituye investigar alcance y causa.", sources: ["nist-ir"] },
    ],
    relations: [
      { source: "threat-modeling", type: "uses", target: "security-risk" }, { source: "threat-modeling", type: "uses", target: "attack-surface" },
      { source: "least-privilege", type: "uses", target: "authorization" }, { source: "authorization", type: "requires", target: "authentication" },
      { source: "multi-factor-authentication", type: "implements", target: "authentication" }, { source: "oauth-2", type: "implements", target: "authorization" },
      { source: "injection", type: "uses", target: "api" }, { source: "cross-site-scripting", type: "uses", target: "javascript" },
      { source: "software-supply-chain", type: "uses", target: "software-dependency" }, { source: "incident-response", type: "uses", target: "observability" },
    ],
    learningPaths: [
      { slug: "fundamentos-y-modelado-de-amenazas", title: "Fundamentos y modelado de amenazas", description: "De los activos y riesgos a controles proporcionados y verificables.", status: "published", blocks: [
        { title: "Expresar el riesgo", intro: "La seguridad empieza por el impacto que importa y la incertidumbre que lo rodea.", concepts: [{ slug: "security-risk", role: "primary" }, { slug: "attack-surface", role: "primary" }] },
        { title: "Razonar sobre ataques", intro: "El modelo conecta arquitectura, fronteras y posibles abusos antes de elegir soluciones.", concepts: [{ slug: "threat-modeling", role: "primary" }, { slug: "software-architecture", role: "support" }] },
        { title: "Limitar el alcance", intro: "Mínimo privilegio contiene errores y compromisos mediante permisos estrechos.", concepts: [{ slug: "least-privilege", role: "primary" }, { slug: "authorization", role: "support" }] },
      ] },
      { slug: "identidad-y-acceso", title: "De la identidad al acceso autorizado", description: "Autenticación robusta, autorización y delegación segura.", status: "published", blocks: [
        { title: "Demostrar identidad", intro: "Autenticar aporta evidencia sobre quién actúa, sin decidir todavía qué puede hacer.", concepts: [{ slug: "authentication", role: "primary" }, { slug: "multi-factor-authentication", role: "primary" }] },
        { title: "Aplicar políticas", intro: "Cada acción sensible necesita una decisión de autorización del lado servidor.", concepts: [{ slug: "authorization", role: "primary" }, { slug: "least-privilege", role: "support" }] },
        { title: "Delegar sin compartir credenciales", intro: "OAuth concede capacidades limitadas mediante tokens y flujos explícitos.", concepts: [{ slug: "oauth-2", role: "primary" }, { slug: "tls", role: "support" }] },
      ] },
      { slug: "seguridad-de-aplicaciones-y-operaciones", title: "Seguridad de aplicaciones y operaciones", description: "Prevenir fallos frecuentes, proteger entregas y responder cuando algo ocurre.", status: "published", blocks: [
        { title: "Separar datos de instrucciones", intro: "Inyección y XSS nacen cuando entradas no confiables cambian el significado del programa.", concepts: [{ slug: "injection", role: "primary" }, { slug: "cross-site-scripting", role: "primary" }] },
        { title: "Proteger lo que se entrega", intro: "El producto incluye dependencias, herramientas y artefactos, no solo código propio.", concepts: [{ slug: "software-supply-chain", role: "primary" }, { slug: "deployment-pipeline", role: "support" }] },
        { title: "Responder con evidencia", intro: "Observabilidad y preparación permiten contener y recuperar sin destruir las pistas.", concepts: [{ slug: "incident-response", role: "primary" }, { slug: "observability", role: "support" }] },
      ] },
    ],
  },
  {
    domainCode: "algorithms", domainName: "Algoritmos y estructuras de datos", domainDescription: "Representación eficiente de información y resolución sistemática de problemas.",
    sources: [{ key: "clrs", title: "Introduction to Algorithms", citation: "Cormen, Leiserson, Rivest & Stein. MIT Press, 4th ed., 2022.", sourceType: "book" }],
    concepts: [
      { slug: "computational-complexity", name: "Complejidad computacional", kind: "abstract_concept", summary: "Crecimiento de los recursos necesarios al aumentar el tamaño de una entrada.", body: "La complejidad permite comparar algoritmos independientemente de una máquina concreta. Distingue tiempo, memoria y casos de análisis, y describe tendencias asintóticas más que duraciones exactas.", sources: ["clrs"] },
      { slug: "big-o-notation", name: "Notación Big O", kind: "abstract_concept", summary: "Cota asintótica superior del crecimiento de una función.", body: "Big O agrupa funciones cuyo crecimiento queda acotado por otra a partir de cierto tamaño. En ingeniería se usa para anticipar cómo cambia el coste al escalar la entrada.", sources: ["clrs"] },
      { slug: "array", name: "Array", kind: "abstract_concept", summary: "Secuencia indexada almacenada de forma contigua o lógicamente equivalente.", body: "Un array ofrece acceso por índice en tiempo constante y recorrido eficiente. Insertar en posiciones interiores puede requerir desplazar elementos y su tamaño puede ser fijo o dinámico.", sources: ["clrs"] },
      { slug: "linked-list", name: "Lista enlazada", kind: "abstract_concept", summary: "Secuencia de nodos conectados mediante referencias.", body: "Una lista enlazada facilita insertar o retirar nodos conocidos sin desplazar el resto, pero acceder por posición requiere recorrerla y dispersa sus elementos en memoria.", sources: ["clrs"] },
      { slug: "stack", name: "Pila", kind: "abstract_concept", summary: "Estructura LIFO donde el último elemento añadido sale primero.", body: "La pila modela llamadas, deshacer y recorridos pendientes mediante operaciones sobre un extremo. Su contrato importa más que la representación concreta.", sources: ["clrs"] },
      { slug: "queue", name: "Cola", kind: "abstract_concept", summary: "Estructura FIFO donde el primer elemento añadido sale primero.", body: "La cola conserva orden de llegada y aparece en planificación, buffers y búsqueda en anchura. Puede implementarse con arrays circulares o nodos enlazados.", sources: ["clrs"] },
      { slug: "hash-table", name: "Tabla hash", kind: "abstract_concept", summary: "Mapa que localiza valores transformando claves en posiciones.", body: "Una tabla hash ofrece acceso esperado constante si la función distribuye bien y se controlan colisiones y carga. No conserva por sí sola orden entre claves.", sources: ["clrs"] },
      { slug: "tree-data-structure", name: "Árbol", kind: "abstract_concept", summary: "Estructura jerárquica de nodos conectados sin ciclos.", body: "Los árboles representan jerarquías y permiten organizar búsquedas. Profundidad, balance y orden de hijos determinan las operaciones eficientes disponibles.", sources: ["clrs"] },
      { slug: "breadth-first-search", name: "Búsqueda en anchura", kind: "algorithm", aliases: ["BFS"], summary: "Recorrido de un grafo por capas de distancia.", body: "BFS usa una cola y descubre primero los vértices a menor número de aristas. En grafos no ponderados permite obtener caminos mínimos y componentes alcanzables.", sources: ["clrs"] },
      { slug: "depth-first-search", name: "Búsqueda en profundidad", kind: "algorithm", aliases: ["DFS"], summary: "Recorrido que explora cada rama antes de retroceder.", body: "DFS usa recursión o una pila para explorar un grafo. Sus tiempos de entrada y salida permiten detectar ciclos, ordenar dependencias y encontrar componentes.", sources: ["clrs"] },
    ],
    relations: [
      { source: "big-o-notation", type: "part_of", target: "computational-complexity" }, { source: "stack", type: "uses", target: "array" },
      { source: "queue", type: "uses", target: "array" }, { source: "hash-table", type: "uses", target: "array" },
      { source: "tree-data-structure", type: "uses", target: "linked-list" }, { source: "breadth-first-search", type: "uses", target: "queue" },
      { source: "depth-first-search", type: "uses", target: "stack" }, { source: "dag", type: "part_of", target: "tree-data-structure" },
    ],
    learningPaths: [
      { slug: "estructuras-de-datos-fundamentales", title: "Estructuras de datos fundamentales", description: "Elegir representaciones según el coste de acceso, inserción y recorrido.", status: "published", blocks: [
        { title: "Secuencias", intro: "Arrays y listas ofrecen compromisos distintos de localidad y modificación.", concepts: [{ slug: "array", role: "primary" }, { slug: "linked-list", role: "primary" }] },
        { title: "Orden de procesamiento", intro: "Pilas y colas expresan qué elemento debe atenderse después.", concepts: [{ slug: "stack", role: "primary" }, { slug: "queue", role: "primary" }] },
        { title: "Buscar por clave y jerarquía", intro: "Tablas hash y árboles organizan acceso mediante propiedades diferentes.", concepts: [{ slug: "hash-table", role: "primary" }, { slug: "tree-data-structure", role: "primary" }] },
      ] },
      { slug: "analizar-y-recorrer-algoritmos", title: "Analizar y recorrer algoritmos", description: "Complejidad y dos estrategias fundamentales para explorar grafos.", status: "published", blocks: [
        { title: "Medir crecimiento", intro: "La notación asintótica permite anticipar el coste antes de elegir implementación.", concepts: [{ slug: "computational-complexity", role: "primary" }, { slug: "big-o-notation", role: "primary" }] },
        { title: "Explorar por capas", intro: "BFS prioriza cercanía mediante una cola.", concepts: [{ slug: "breadth-first-search", role: "primary" }, { slug: "queue", role: "support" }] },
        { title: "Explorar por ramas", intro: "DFS profundiza y retrocede mediante una pila explícita o implícita.", concepts: [{ slug: "depth-first-search", role: "primary" }, { slug: "stack", role: "support" }] },
      ] },
    ],
  },
  {
    domainCode: "computer-systems", domainName: "Arquitectura y sistemas", domainDescription: "Ejecución de programas desde el procesador hasta la concurrencia del sistema operativo.",
    sources: [{ key: "csapp", title: "Computer Systems: A Programmer's Perspective", citation: "Bryant & O'Hallaron. Pearson, 3rd ed., 2015.", sourceType: "book" }],
    concepts: [
      { slug: "cpu", name: "CPU", kind: "abstract_concept", aliases: ["Procesador"], summary: "Unidad que ejecuta instrucciones y coordina operaciones del computador.", body: "La CPU obtiene, decodifica y ejecuta instrucciones usando registros, unidades funcionales y memoria. Su rendimiento depende de frecuencia, paralelismo interno, cachés y patrón de trabajo.", sources: ["csapp"] },
      { slug: "machine-instruction", name: "Instrucción de máquina", kind: "abstract_concept", summary: "Operación codificada que un procesador puede ejecutar.", body: "Una instrucción expresa operación, operandos y control según una arquitectura. Los compiladores traducen programas a secuencias que respetan registros, memoria y convenciones de llamada.", sources: ["csapp"] },
      { slug: "cpu-register", name: "Registro de CPU", kind: "abstract_concept", summary: "Almacenamiento pequeño y rápido directamente accesible por instrucciones.", body: "Los registros mantienen operandos, direcciones y estado inmediato. Son escasos y su asignación influye en el código generado y en el coste de acceder a memoria.", sources: ["csapp"] },
      { slug: "memory-hierarchy", name: "Jerarquía de memoria", kind: "abstract_concept", summary: "Capas de almacenamiento que equilibran capacidad, coste y latencia.", body: "Registros, cachés, RAM y almacenamiento persistente forman niveles. Los programas rápidos aprovechan localidad temporal y espacial para trabajar cerca del procesador.", sources: ["csapp"] },
      { slug: "cpu-cache", name: "Caché de CPU", kind: "abstract_concept", summary: "Memoria rápida que conserva bloques usados recientemente por el procesador.", body: "La caché explota localidad para ocultar parte de la latencia de RAM. Tamaño de línea, niveles, asociatividad y coherencia determinan aciertos y costes.", sources: ["csapp"] },
      { slug: "thread", name: "Hilo", kind: "abstract_concept", summary: "Flujo de ejecución que comparte recursos de un proceso.", body: "Los hilos comparten memoria y descriptores, pero mantienen pila y estado de ejecución propios. Facilitan concurrencia y también permiten interferencias que requieren sincronización.", sources: ["csapp"] },
      { slug: "race-condition", name: "Condición de carrera", kind: "abstract_concept", summary: "Fallo cuyo resultado depende de un orden no controlado entre operaciones concurrentes.", body: "Una carrera ocurre cuando varios agentes acceden a estado compartido y al menos uno modifica sin coordinación suficiente. Puede desaparecer al depurar y reaparecer bajo otra planificación.", sources: ["csapp"] },
      { slug: "mutex", name: "Mutex", kind: "abstract_concept", summary: "Mecanismo de exclusión mutua para proteger una sección crítica.", body: "Un mutex permite que un solo hilo posea el bloqueo. Debe mantenerse durante el mínimo trabajo necesario y adquirirse en un orden consistente para reducir bloqueos y deadlocks.", sources: ["csapp"] },
      { slug: "deadlock", name: "Interbloqueo", kind: "abstract_concept", aliases: ["Deadlock"], summary: "Estado donde participantes esperan indefinidamente recursos retenidos entre sí.", body: "El interbloqueo requiere exclusión, retención, ausencia de expropiación y espera circular. Puede prevenirse rompiendo alguna condición o detectarse y recuperarse.", sources: ["csapp"] },
      { slug: "event-loop", name: "Bucle de eventos", kind: "abstract_concept", summary: "Ciclo que despacha eventos y continuaciones sin dedicar un hilo por espera.", body: "El bucle de eventos coordina E/S asíncrona y callbacks sobre una cola. El trabajo prolongado debe delegarse para no bloquear la capacidad de atender nuevos eventos.", sources: ["csapp"] },
    ],
    relations: [
      { source: "machine-instruction", type: "runs_on", target: "cpu" }, { source: "cpu-register", type: "part_of", target: "cpu" },
      { source: "cpu-cache", type: "part_of", target: "memory-hierarchy" }, { source: "virtual-memory", type: "part_of", target: "memory-hierarchy" },
      { source: "thread", type: "part_of", target: "process" }, { source: "race-condition", type: "requires", target: "thread" },
      { source: "mutex", type: "uses", target: "thread" }, { source: "deadlock", type: "uses", target: "mutex" },
      { source: "event-loop", type: "uses", target: "queue" },
    ],
    learningPaths: [
      { slug: "de-instrucciones-a-memoria", title: "De instrucciones a memoria", description: "Cómo la CPU ejecuta código y por qué la localidad determina rendimiento.", status: "published", blocks: [
        { title: "Ejecutar instrucciones", intro: "El procesador opera con instrucciones y un conjunto reducido de registros.", concepts: [{ slug: "cpu", role: "primary" }, { slug: "machine-instruction", role: "primary" }, { slug: "cpu-register", role: "support" }] },
        { title: "Acercar los datos", intro: "La jerarquía amortigua la diferencia de velocidad entre cómputo y almacenamiento.", concepts: [{ slug: "memory-hierarchy", role: "primary" }, { slug: "cpu-cache", role: "primary" }, { slug: "virtual-memory", role: "support" }] },
      ] },
      { slug: "concurrencia-segura", title: "Programación concurrente segura", description: "Hilos, carreras, exclusión y esperas circulares.", status: "published", blocks: [
        { title: "Compartir ejecución", intro: "Los hilos aportan concurrencia dentro de un proceso y comparten su memoria.", concepts: [{ slug: "thread", role: "primary" }, { slug: "process", role: "support" }] },
        { title: "Proteger estado", intro: "Las carreras revelan accesos compartidos sin una relación de orden suficiente.", concepts: [{ slug: "race-condition", role: "primary" }, { slug: "mutex", role: "primary" }] },
        { title: "Evitar esperas circulares", intro: "Coordinar varios bloqueos exige un orden y una política de recuperación.", concepts: [{ slug: "deadlock", role: "primary" }, { slug: "mutex", role: "support" }] },
        { title: "Esperar sin bloquear", intro: "El bucle de eventos organiza E/S concurrente alrededor de colas.", concepts: [{ slug: "event-loop", role: "primary" }, { slug: "queue", role: "support" }] },
      ] },
    ],
  },
  {
    domainCode: "programming-languages", domainName: "Lenguajes y paradigmas", domainDescription: "Modelos de tipos, memoria y ejecución para expresar programas.",
    sources: [{ key: "crafting", title: "Crafting Interpreters", url: "https://craftinginterpreters.com/", sourceType: "book" }],
    concepts: [
      { slug: "type-system", name: "Sistema de tipos", kind: "abstract_concept", summary: "Reglas que clasifican valores y operaciones válidas de un programa.", body: "Un sistema de tipos previene determinadas combinaciones inválidas y documenta contratos. Puede comprobarse antes o durante la ejecución y admitir inferencia, genéricos o subtipado.", sources: ["crafting"] },
      { slug: "static-typing", name: "Tipado estático", kind: "abstract_concept", summary: "Comprobación de tipos principalmente antes de ejecutar el programa.", body: "El tipado estático detecta familias de errores y permite herramientas y optimizaciones. Sus garantías dependen del sistema concreto, no simplemente de declarar tipos explícitos.", sources: ["crafting"] },
      { slug: "dynamic-typing", name: "Tipado dinámico", kind: "abstract_concept", summary: "Comprobación de operaciones según los valores presentes durante la ejecución.", body: "En tipado dinámico los valores llevan comportamiento o tipo en runtime. Aporta flexibilidad y exige pruebas y observabilidad para fallos que no se descartan antes.", sources: ["crafting"] },
      { slug: "garbage-collection", name: "Recolección de basura", kind: "algorithm", aliases: ["GC"], summary: "Recuperación automática de memoria que ya no es alcanzable.", body: "Un recolector identifica objetos vivos mediante trazado o conteo y reutiliza el resto. Reduce errores de liberación manual a cambio de coste, pausas y decisiones de ajuste.", sources: ["crafting"] },
      { slug: "runtime-system", name: "Sistema de ejecución", kind: "abstract_concept", aliases: ["Runtime"], summary: "Infraestructura que sostiene un programa mientras se ejecuta.", body: "El runtime implementa representación de valores, llamadas, memoria, excepciones y servicios del lenguaje. Puede incluir intérprete, máquina virtual o compilación JIT.", sources: ["crafting"] },
      { slug: "object-oriented-programming", name: "Programación orientada a objetos", kind: "abstract_concept", aliases: ["OOP"], summary: "Paradigma que organiza estado y comportamiento alrededor de objetos.", body: "La orientación a objetos combina encapsulación, composición y despacho dinámico. Las clases son una realización frecuente, no la definición completa del paradigma.", sources: ["crafting"] },
      { slug: "functional-programming", name: "Programación funcional", kind: "abstract_concept", aliases: ["FP"], summary: "Paradigma que enfatiza funciones, composición e inmutabilidad.", body: "La programación funcional trata funciones como valores y reduce estado mutable compartido. Pureza y tipos algebraicos facilitan razonar sobre transformaciones y efectos.", sources: ["crafting"] },
      { slug: "closure", name: "Clausura léxica", kind: "abstract_concept", aliases: ["Closure"], summary: "Función que conserva acceso a variables de su entorno de definición.", body: "Una clausura combina código y entorno capturado. Permite callbacks, fábricas y encapsulación, y obliga al runtime a prolongar la vida de determinadas variables.", sources: ["crafting"] },
    ],
    relations: [
      { source: "static-typing", type: "part_of", target: "type-system" }, { source: "dynamic-typing", type: "part_of", target: "type-system" },
      { source: "garbage-collection", type: "part_of", target: "runtime-system" }, { source: "interpreter", type: "part_of", target: "runtime-system" },
      { source: "python", type: "uses", target: "dynamic-typing" }, { source: "closure", type: "uses", target: "functional-programming" },
    ],
    learningPaths: [
      { slug: "tipos-memoria-y-runtime", title: "Tipos, memoria y runtime", description: "Qué comprueba un lenguaje y qué infraestructura necesita al ejecutarse.", status: "published", blocks: [
        { title: "Clasificar operaciones", intro: "Los tipos expresan qué combinaciones tienen significado dentro del lenguaje.", concepts: [{ slug: "type-system", role: "primary" }, { slug: "static-typing", role: "primary" }, { slug: "dynamic-typing", role: "primary" }] },
        { title: "Sostener la ejecución", intro: "El runtime representa valores, llamadas y memoria más allá del código fuente.", concepts: [{ slug: "runtime-system", role: "primary" }, { slug: "garbage-collection", role: "primary" }, { slug: "interpreter", role: "support" }] },
      ] },
      { slug: "paradigmas-de-programacion", title: "Paradigmas de programación", description: "Dos formas complementarias de organizar estado, comportamiento y composición.", status: "published", blocks: [
        { title: "Objetos y responsabilidades", intro: "Los objetos agrupan estado y comportamiento detrás de fronteras.", concepts: [{ slug: "object-oriented-programming", role: "primary" }, { slug: "software-module", role: "support" }] },
        { title: "Funciones y transformaciones", intro: "Funciones y clausuras permiten componer comportamiento reduciendo estado compartido.", concepts: [{ slug: "functional-programming", role: "primary" }, { slug: "closure", role: "primary" }] },
      ] },
    ],
  },
  {
    domainCode: "backend", domainName: "Backend y plataformas web", domainDescription: "Servicios, comunicación y entrega de aplicaciones web escalables.",
    sources: [{ key: "http-semantics", title: "RFC 9110: HTTP Semantics", url: "https://www.rfc-editor.org/rfc/rfc9110", sourceType: "rfc" }],
    concepts: [
      { slug: "application-server", name: "Servidor de aplicaciones", kind: "abstract_concept", summary: "Proceso que ejecuta lógica de aplicación y atiende solicitudes.", body: "Un servidor de aplicaciones transforma entradas en respuestas coordinando reglas, datos y dependencias. Debe gestionar concurrencia, límites, errores y apagado ordenado.", sources: ["http-semantics"] },
      { slug: "middleware", name: "Middleware", kind: "abstract_concept", summary: "Componente que procesa una interacción antes o después del manejador principal.", body: "El middleware encapsula capacidades transversales como autenticación, trazas, límites o compresión. El orden de la cadena forma parte de su comportamiento.", sources: ["http-semantics"] },
      { slug: "reverse-proxy", name: "Proxy inverso", kind: "abstract_concept", summary: "Intermediario que recibe tráfico y lo reenvía a servidores internos.", body: "Un proxy inverso puede terminar TLS, enrutar, limitar y equilibrar solicitudes. Debe propagar identidad y direcciones mediante cabeceras confiables y fronteras bien configuradas.", sources: ["http-semantics"] },
      { slug: "http-cache", name: "Caché HTTP", kind: "abstract_concept", summary: "Reutilización controlada de respuestas según la semántica de HTTP.", body: "Cabeceras de frescura y validadores permiten evitar transferencias sin servir contenido incorrecto. La clave de caché debe incluir las dimensiones que cambian la representación.", sources: ["http-semantics"] },
      { slug: "rate-limiting", name: "Limitación de tasa", kind: "algorithm", aliases: ["Rate limiting"], summary: "Control del número de operaciones admitidas durante un intervalo.", body: "Limitar tasa protege capacidad y reduce abuso mediante cuotas asociadas a una identidad o recurso. Ventanas, token buckets y respuestas de rechazo deben alinearse con el coste real.", sources: ["http-semantics"] },
      { slug: "websocket", name: "WebSocket", kind: "protocol", summary: "Canal bidireccional persistente establecido desde una conexión web.", body: "WebSocket permite intercambiar mensajes en ambas direcciones sin una solicitud HTTP por evento. Requiere gestionar conexiones duraderas, presión, autenticación y recuperación.", sources: ["http-semantics"] },
      { slug: "webhook", name: "Webhook", kind: "abstract_concept", summary: "Notificación HTTP enviada a una URL registrada cuando ocurre un evento.", body: "Un webhook invierte el sondeo: el productor llama al consumidor. Firmas, reintentos, idempotencia y registro de entregas son necesarios para hacerlo fiable.", sources: ["http-semantics"] },
      { slug: "content-delivery-network", name: "Red de distribución de contenido", kind: "abstract_concept", aliases: ["CDN"], summary: "Red de puntos cercanos que entrega contenido cacheable a usuarios.", body: "Una CDN reduce latencia y descarga el origen mediante copias distribuidas. Purga, claves, TLS y comportamiento ante fallos determinan la coherencia observada.", sources: ["http-semantics"] },
    ],
    relations: [
      { source: "application-server", type: "uses", target: "api" }, { source: "middleware", type: "part_of", target: "application-server" },
      { source: "reverse-proxy", type: "uses", target: "http" }, { source: "http-cache", type: "uses", target: "http" },
      { source: "rate-limiting", type: "part_of", target: "middleware" }, { source: "websocket", type: "uses", target: "tcp" },
      { source: "webhook", type: "uses", target: "idempotency" }, { source: "content-delivery-network", type: "uses", target: "http-cache" },
    ],
    learningPaths: [
      { slug: "construir-un-backend-web", title: "Construir un backend web", description: "Del servidor y su cadena de procesamiento a una frontera operable.", status: "published", blocks: [
        { title: "Atender solicitudes", intro: "El servidor aloja la lógica y expone contratos mediante una API.", concepts: [{ slug: "application-server", role: "primary" }, { slug: "api", role: "support" }] },
        { title: "Aplicar políticas transversales", intro: "Middleware y límites protegen recursos sin duplicar lógica en cada operación.", concepts: [{ slug: "middleware", role: "primary" }, { slug: "rate-limiting", role: "primary" }] },
        { title: "Publicar el servicio", intro: "El proxy establece una frontera estable para TLS, rutas y servidores internos.", concepts: [{ slug: "reverse-proxy", role: "primary" }, { slug: "tls", role: "support" }] },
      ] },
      { slug: "entrega-y-comunicacion-web", title: "Entrega y comunicación web", description: "Caché, distribución, canales persistentes y eventos salientes.", status: "published", blocks: [
        { title: "Reutilizar respuestas", intro: "La caché HTTP conserva semántica mientras reduce trabajo y transferencia.", concepts: [{ slug: "http-cache", role: "primary" }, { slug: "content-delivery-network", role: "primary" }] },
        { title: "Mantener un canal", intro: "WebSocket sirve interacciones bidireccionales que no encajan en petición y respuesta aisladas.", concepts: [{ slug: "websocket", role: "primary" }, { slug: "tcp", role: "support" }] },
        { title: "Notificar otros sistemas", intro: "Los webhooks entregan eventos con reintentos que el consumidor debe poder repetir.", concepts: [{ slug: "webhook", role: "primary" }, { slug: "idempotency", role: "support" }] },
      ] },
    ],
  },
  {
    domainCode: "data-platforms", domainName: "Plataformas de datos", domainDescription: "Procesamiento analítico, streaming, gobierno y recuperación de conocimiento para IA.",
    sources: [{ key: "dama", title: "DAMA-DMBOK: Data Management Body of Knowledge", citation: "DAMA International, 2nd ed., 2017.", sourceType: "book" }],
    concepts: [
      { slug: "etl", name: "ETL", kind: "abstract_concept", aliases: ["Extract, Transform, Load"], summary: "Proceso que extrae, transforma y carga datos en un destino analítico.", body: "ETL convierte fuentes heterogéneas a modelos y reglas de calidad antes de cargar. Debe ser reproducible, observable y capaz de reanudar sin duplicar resultados.", sources: ["dama"] },
      { slug: "stream-processing", name: "Procesamiento de flujos", kind: "abstract_concept", aliases: ["Stream processing"], summary: "Procesamiento continuo de eventos conforme llegan.", body: "El streaming trabaja con secuencias potencialmente ilimitadas. Ventanas, tiempo de evento, retrasos y garantías de entrega determinan el significado de los resultados.", sources: ["dama"] },
      { slug: "data-lake", name: "Lago de datos", kind: "abstract_concept", aliases: ["Data lake"], summary: "Repositorio de datos en formatos variados para usos posteriores.", body: "Un lago conserva datos brutos y refinados sobre almacenamiento escalable. Sin catálogo, propiedad y calidad puede convertirse en un conjunto difícil de interpretar.", sources: ["dama"] },
      { slug: "data-quality", name: "Calidad de datos", kind: "abstract_concept", summary: "Adecuación de los datos respecto a reglas y usos definidos.", body: "La calidad comprende exactitud, completitud, consistencia, oportunidad y unicidad. Debe medirse en puntos concretos del flujo y asignarse a responsables capaces de corregir causas.", sources: ["dama"] },
      { slug: "data-lineage", name: "Linaje de datos", kind: "abstract_concept", summary: "Registro del origen y las transformaciones sufridas por un dato.", body: "El linaje conecta resultados con fuentes, versiones y procesos. Permite investigar errores, evaluar impacto y demostrar cómo se produjo una cifra o conjunto de entrenamiento.", sources: ["dama"] },
      { slug: "embedding", name: "Embedding", kind: "abstract_concept", summary: "Representación vectorial aprendida que aproxima relaciones semánticas.", body: "Un embedding sitúa elementos en un espacio donde ciertas distancias capturan similitud. Su utilidad depende del modelo, los datos y la métrica, y puede heredar sesgos.", sources: ["dama"] },
      { slug: "vector-database", name: "Base de datos vectorial", kind: "abstract_concept", summary: "Sistema optimizado para recuperar vectores cercanos a una consulta.", body: "Una base vectorial indexa embeddings para búsqueda aproximada y combina filtros con similitud. Índice, métrica y recall deben evaluarse sobre consultas reales.", sources: ["dama"] },
      { slug: "retrieval-augmented-generation", name: "Generación aumentada por recuperación", kind: "abstract_concept", aliases: ["RAG"], summary: "Patrón que aporta documentos recuperados al contexto de un modelo generativo.", body: "RAG separa recuperación y generación para usar conocimiento externo actualizado. Debe evaluar cobertura, ranking, citas y comportamiento cuando no existe evidencia suficiente.", sources: ["dama"] },
    ],
    relations: [
      { source: "etl", type: "part_of", target: "data-pipeline" }, { source: "stream-processing", type: "part_of", target: "data-pipeline" },
      { source: "data-lake", type: "uses", target: "object-storage" }, { source: "data-quality", type: "requires", target: "data-pipeline" },
      { source: "data-lineage", type: "uses", target: "data-pipeline" }, { source: "vector-database", type: "uses", target: "embedding" },
      { source: "retrieval-augmented-generation", type: "uses", target: "vector-database" }, { source: "retrieval-augmented-generation", type: "uses", target: "generative-ai" },
    ],
    learningPaths: [
      { slug: "construir-una-plataforma-de-datos", title: "Construir una plataforma de datos", description: "Ingesta, almacenamiento y confianza desde batch hasta streaming.", status: "published", blocks: [
        { title: "Mover y transformar", intro: "ETL hace explícito cómo llegan los datos y qué reglas los convierten.", concepts: [{ slug: "etl", role: "primary" }, { slug: "data-pipeline", role: "support" }] },
        { title: "Procesar eventos continuos", intro: "Streaming añade tiempo, orden y resultados que cambian sin un final de lote.", concepts: [{ slug: "stream-processing", role: "primary" }, { slug: "event-driven-architecture", role: "support" }] },
        { title: "Conservar con contexto", intro: "Un lago necesita calidad y linaje para no perder el significado de sus objetos.", concepts: [{ slug: "data-lake", role: "primary" }, { slug: "data-quality", role: "primary" }, { slug: "data-lineage", role: "primary" }] },
      ] },
      { slug: "construir-rag-evaluable", title: "Construir un sistema RAG evaluable", description: "Representar, recuperar y aportar evidencia a una IA generativa.", status: "published", blocks: [
        { title: "Representar significado", intro: "Los embeddings convierten fragmentos y consultas en vectores comparables.", concepts: [{ slug: "embedding", role: "primary" }] },
        { title: "Recuperar contexto", intro: "El índice vectorial aproxima vecinos y aplica filtros antes de generar.", concepts: [{ slug: "vector-database", role: "primary" }, { slug: "embedding", role: "support" }] },
        { title: "Generar con evidencia", intro: "RAG aporta documentos, pero aún exige evaluar recuperación, citas y abstención.", concepts: [{ slug: "retrieval-augmented-generation", role: "primary" }, { slug: "generative-ai", role: "support" }, { slug: "model-evaluation", role: "support" }] },
      ] },
    ],
  },
  {
    domainCode: "responsible-tech", domainName: "Tecnología responsable", domainDescription: "Privacidad, accesibilidad, ética y sostenibilidad durante el ciclo de vida tecnológico.",
    sources: [{ key: "privacy", title: "NIST Privacy Framework", url: "https://www.nist.gov/privacy-framework", sourceType: "official_doc" }],
    concepts: [
      { slug: "privacy-by-design", name: "Privacidad desde el diseño", kind: "abstract_concept", summary: "Integración de objetivos de privacidad desde las primeras decisiones del sistema.", body: "Privacidad desde el diseño convierte expectativas y riesgos en arquitectura, valores predeterminados y controles verificables. No consiste en añadir únicamente un aviso al final.", sources: ["privacy"] },
      { slug: "data-minimization", name: "Minimización de datos", kind: "abstract_concept", summary: "Recoger y conservar únicamente los datos necesarios para una finalidad.", body: "Minimizar reduce impacto, coste y superficie de exposición. Exige justificar campos, granularidad, acceso y plazo de retención, además de eliminar copias derivadas.", sources: ["privacy"] },
      { slug: "data-retention", name: "Retención de datos", kind: "abstract_concept", summary: "Política que determina cuánto tiempo se conservan datos y cuándo se eliminan.", body: "La retención relaciona finalidad, obligación, recuperación y riesgo. Debe aplicarse también a logs, copias de seguridad, exportaciones y sistemas derivados.", sources: ["privacy"] },
      { slug: "anonymization", name: "Anonimización", kind: "abstract_concept", summary: "Transformación destinada a impedir razonablemente identificar personas.", body: "Eliminar nombres no garantiza anonimato: combinaciones y datos externos pueden reidentificar. La técnica y el riesgo deben evaluarse según el conjunto y su contexto de publicación.", sources: ["privacy"] },
      { slug: "algorithmic-bias", name: "Sesgo algorítmico", kind: "abstract_concept", summary: "Diferencia sistemática que perjudica injustificadamente a determinados grupos.", body: "El sesgo puede proceder de objetivos, muestreo, etiquetas, variables o despliegue. Se investiga desagregando resultados y entendiendo procesos sociales, no mediante una única métrica universal.", sources: ["privacy"] },
      { slug: "explainability", name: "Explicabilidad", kind: "abstract_concept", summary: "Capacidad de ofrecer razones útiles sobre el comportamiento de un sistema.", body: "Una explicación debe responder a una audiencia y decisión concretas. Transparencia del modelo, justificaciones locales y documentación aportan información distinta y no garantizan por sí solas justicia.", sources: ["privacy"] },
      { slug: "open-source-license", name: "Licencia de código abierto", kind: "abstract_concept", summary: "Condiciones jurídicas para usar, estudiar, modificar y redistribuir software.", body: "Una licencia define permisos y obligaciones sobre código y derivados. Compatibilidad, atribución, copyleft y distribución deben revisarse junto con las dependencias.", sources: ["privacy"] },
      { slug: "sustainable-software", name: "Software sostenible", kind: "abstract_concept", summary: "Práctica de reducir impactos ambientales y prolongar la utilidad del software.", body: "El software sostenible considera energía, hardware, transferencia, utilización y vida útil. Medir el sistema completo evita optimizaciones que solo desplazan el consumo a otra capa.", sources: ["privacy"] },
    ],
    relations: [
      { source: "data-minimization", type: "part_of", target: "privacy-by-design" }, { source: "data-retention", type: "part_of", target: "privacy-by-design" },
      { source: "anonymization", type: "uses", target: "data-minimization" }, { source: "algorithmic-bias", type: "uses", target: "machine-learning" },
      { source: "explainability", type: "uses", target: "model-evaluation" }, { source: "open-source-license", type: "uses", target: "software-dependency" },
      { source: "sustainable-software", type: "uses", target: "observability" },
    ],
    learningPaths: [
      { slug: "privacidad-desde-el-diseno", title: "Privacidad desde el diseño", description: "Reducir datos, limitar su vida y evaluar el riesgo de identificación.", status: "published", blocks: [
        { title: "Diseñar con finalidad", intro: "La privacidad se decide al modelar datos y operaciones, antes de redactar avisos.", concepts: [{ slug: "privacy-by-design", role: "primary" }, { slug: "data-minimization", role: "primary" }] },
        { title: "Limitar la vida de los datos", intro: "Conservar indefinidamente convierte cada copia en riesgo acumulado.", concepts: [{ slug: "data-retention", role: "primary" }, { slug: "data-minimization", role: "support" }] },
        { title: "Compartir con cautela", intro: "Anonimizar requiere evaluar combinaciones y fuentes externas de reidentificación.", concepts: [{ slug: "anonymization", role: "primary" }] },
      ] },
      { slug: "disenar-tecnologia-responsable", title: "Diseñar tecnología responsable", description: "Evaluar equidad, explicaciones, licencias e impacto material.", status: "published", blocks: [
        { title: "Examinar resultados", intro: "Sesgo y explicabilidad obligan a estudiar a quién sirve y perjudica el sistema.", concepts: [{ slug: "algorithmic-bias", role: "primary" }, { slug: "explainability", role: "primary" }, { slug: "model-evaluation", role: "support" }] },
        { title: "Respetar el ecosistema", intro: "Las dependencias tienen condiciones legales además de técnicas.", concepts: [{ slug: "open-source-license", role: "primary" }, { slug: "software-dependency", role: "support" }] },
        { title: "Medir impacto material", intro: "Rendimiento, capacidad y vida útil conectan decisiones de software con consumo físico.", concepts: [{ slug: "sustainable-software", role: "primary" }, { slug: "observability", role: "support" }] },
      ] },
    ],
  },
];
