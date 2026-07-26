/**
 * DATOS DEL DOMINIO "cs" (informatica).
 *
 * Este es el unico fichero del backend que sabe que existen TCP, Docker o Git.
 * Es deliberadamente datos puros, sin acceso a base de datos: el motor
 * (engine/, validation/) no importa nada de aqui. Sembrar otro dominio
 * consiste en escribir otro fichero como este.
 */
import type { Cardinality, SourceType, UserRole } from "../../db/schema.js";

export interface SeedUser {
  username: string;
  email: string;
  role: UserRole;
}

export interface SeedConceptKind {
  code: string;
  label: string;
  /** true = clasificacion generica del motor (domain_id NULL en la tabla). */
  generic?: boolean;
}

export interface SeedRelationType {
  code: string;
  label: string;
  /** code del tipo inverso; se enlaza en una segunda pasada. */
  inverse?: string;
  isSymmetric?: boolean;
  isTransitive?: boolean;
  allowCycles?: boolean;
  cardinality?: Cardinality;
  generic?: boolean;
}

export interface SeedSource {
  key: string;
  title: string;
  url?: string;
  citation?: string;
  sourceType: SourceType;
}

export interface SeedConcept {
  slug: string;
  name: string;
  kind: string;
  aliases?: string[];
  summary: string;
  body: string;
  /** keys de SeedSource que respaldan esta version del concepto. */
  sources?: string[];
}

export interface SeedRelation {
  source: string;
  type: string;
  target: string;
}

export const domainCode = "cs";
export const domainName = "Informatica";

/**
 * Usuarios de prueba. Sin login real en el MVP: el frontend elige "actuar como"
 * uno de estos y lo manda en la cabecera X-User-Id.
 */
export const users: SeedUser[] = [
  { username: "ana", email: "ana@phoenix.local", role: "contributor" },
  { username: "bruno", email: "bruno@phoenix.local", role: "contributor" },
  { username: "carla", email: "carla@phoenix.local", role: "reviewer" },
  { username: "0x-unkwn0wn", email: "0x-unkwn0wn@phoenix.local", role: "admin" },
];

/** Autor al que se atribuye el contenido sembrado (el bootstrap del grafo). */
export const seedAuthorUsername = "0x-unkwn0wn";

/**
 * Clasificaciones. Las cuatro especificas de informatica viven en el dominio;
 * "abstract_concept" es generica del motor porque "idea sin encarnacion
 * concreta" no es una nocion propia de informatica.
 */
export const conceptKinds: SeedConceptKind[] = [
  { code: "abstract_concept", label: "Concepto abstracto", generic: true },
  { code: "protocol", label: "Protocolo" },
  { code: "tool", label: "Herramienta" },
  { code: "operating_system", label: "Sistema operativo" },
  { code: "algorithm", label: "Algoritmo" },
  { code: "language", label: "Lenguaje de programacion" },
];

/**
 * Tipos de relacion. Todos genericos del motor: "requiere", "utiliza" o
 * "implementa" no son nociones de informatica, sirven igual para biologia o
 * derecho. Un dominio solo deberia declarar tipos propios cuando de verdad los
 * necesite.
 *
 * required_by y preceded_by existen solo como inversas para recorrer y mostrar
 * el grafo en la direccion contraria: no se siembran instancias de ellas,
 * porque materializar las dos direcciones duplicaria la misma arista.
 */
export const relationTypes: SeedRelationType[] = [
  {
    code: "requires",
    label: "Requiere",
    inverse: "required_by",
    isTransitive: true,
    allowCycles: false,
    generic: true,
  },
  {
    code: "required_by",
    label: "Es requerido por",
    inverse: "requires",
    isTransitive: true,
    allowCycles: false,
    generic: true,
  },
  { code: "uses", label: "Utiliza", allowCycles: false, generic: true },
  { code: "implements", label: "Implementa", allowCycles: false, generic: true },
  { code: "part_of", label: "Es parte de", isTransitive: true, allowCycles: false, generic: true },
  {
    code: "compares_with",
    label: "Se compara con",
    isSymmetric: true,
    allowCycles: true,
    generic: true,
  },
  {
    // Sucesion de estandares: cada version tiene como maximo una predecesora
    // y una sucesora directa, de ahi el one-to-one.
    code: "succeeds",
    label: "Sucede a",
    inverse: "preceded_by",
    allowCycles: false,
    cardinality: "one-to-one",
    generic: true,
  },
  {
    code: "preceded_by",
    label: "Es precedido por",
    inverse: "succeeds",
    allowCycles: false,
    cardinality: "one-to-one",
    generic: true,
  },
];

export const sources: SeedSource[] = [
  { key: "rfc9293", title: "RFC 9293: Transmission Control Protocol (TCP)", url: "https://www.rfc-editor.org/rfc/rfc9293", sourceType: "rfc" },
  { key: "rfc768", title: "RFC 768: User Datagram Protocol", url: "https://www.rfc-editor.org/rfc/rfc768", sourceType: "rfc" },
  { key: "rfc791", title: "RFC 791: Internet Protocol", url: "https://www.rfc-editor.org/rfc/rfc791", sourceType: "rfc" },
  { key: "rfc8200", title: "RFC 8200: Internet Protocol, Version 6 (IPv6) Specification", url: "https://www.rfc-editor.org/rfc/rfc8200", sourceType: "rfc" },
  { key: "rfc1035", title: "RFC 1035: Domain Names - Implementation and Specification", url: "https://www.rfc-editor.org/rfc/rfc1035", sourceType: "rfc" },
  { key: "rfc9110", title: "RFC 9110: HTTP Semantics", url: "https://www.rfc-editor.org/rfc/rfc9110", sourceType: "rfc" },
  { key: "rfc8446", title: "RFC 8446: The Transport Layer Security (TLS) Protocol Version 1.3", url: "https://www.rfc-editor.org/rfc/rfc8446", sourceType: "rfc" },
  { key: "rfc3174", title: "RFC 3174: US Secure Hash Algorithm 1 (SHA1)", url: "https://www.rfc-editor.org/rfc/rfc3174", sourceType: "rfc" },
  { key: "docker-docs", title: "Docker Docs: Overview", url: "https://docs.docker.com/get-started/docker-overview/", sourceType: "official_doc" },
  { key: "kernel-docs", title: "The Linux Kernel documentation", url: "https://docs.kernel.org/", sourceType: "official_doc" },
  { key: "man-namespaces", title: "namespaces(7) - Linux manual page", url: "https://man7.org/linux/man-pages/man7/namespaces.7.html", sourceType: "official_doc" },
  { key: "man-cgroups", title: "cgroups(7) - Linux manual page", url: "https://man7.org/linux/man-pages/man7/cgroups.7.html", sourceType: "official_doc" },
  { key: "pro-git", title: "Pro Git (2nd edition)", url: "https://git-scm.com/book/en/v2", citation: "Chacon, S. y Straub, B. Pro Git, 2a ed. Apress, 2014.", sourceType: "book" },
  { key: "python-docs", title: "The Python Language Reference", url: "https://docs.python.org/3/reference/", sourceType: "official_doc" },
  { key: "c-std", title: "ISO/IEC 9899:2018 - Programming languages - C", citation: "ISO/IEC 9899:2018 (C17).", sourceType: "other" },
  { key: "tanenbaum-os", title: "Modern Operating Systems", citation: "Tanenbaum, A. S. y Bos, H. Modern Operating Systems, 4a ed. Pearson, 2015.", sourceType: "book" },
  { key: "clrs", title: "Introduction to Algorithms", citation: "Cormen, T. H. et al. Introduction to Algorithms, 4a ed. MIT Press, 2022.", sourceType: "book" },
];

export const concepts: SeedConcept[] = [
  {
    slug: "ip",
    name: "IP",
    kind: "protocol",
    aliases: ["Internet Protocol"],
    summary:
      "Protocolo de capa de red que direcciona y encamina paquetes entre redes distintas, sin garantizar entrega ni orden.",
    body:
      "IP es el protocolo que hace que Internet sea *inter*-red: define un espacio de direcciones global y las reglas para que un paquete salte de router en router hasta su destino.\n\n" +
      "Su servicio es deliberadamente minimo (*best-effort*): un paquete puede perderse, duplicarse, llegar desordenado o corrupto. Esa simplicidad es lo que permite que IP funcione sobre cualquier tecnologia de enlace, y es la razon de que existan protocolos de transporte como TCP encima.",
    sources: ["rfc791", "rfc8200"],
  },
  {
    slug: "ipv4",
    name: "IPv4",
    kind: "protocol",
    aliases: ["Internet Protocol version 4"],
    summary:
      "Version de IP con direcciones de 32 bits, todavia dominante en el borde de Internet.",
    body:
      "IPv4 usa direcciones de 32 bits (unos 4.300 millones), escritas en notacion decimal punteada (`192.0.2.1`).\n\n" +
      "El agotamiento de ese espacio se ha ido posponiendo con NAT y asignacion privada, a costa de romper la conectividad extremo a extremo que IP asumia originalmente.",
    sources: ["rfc791"],
  },
  {
    slug: "ipv6",
    name: "IPv6",
    kind: "protocol",
    aliases: ["Internet Protocol version 6"],
    summary:
      "Version de IP con direcciones de 128 bits, cabecera simplificada y autoconfiguracion, sucesora de IPv4.",
    body:
      "IPv6 amplia las direcciones a 128 bits, lo que elimina la necesidad de NAT, y simplifica la cabecera para abaratar el reenvio en los routers.\n\n" +
      "Anade autoconfiguracion sin estado (SLAAC) y hace obligatorio el soporte de fragmentacion solo en el origen. No es compatible a nivel de paquete con IPv4: la transicion se hace con pilas duales o traduccion.",
    sources: ["rfc8200"],
  },
  {
    slug: "tcp",
    name: "TCP",
    kind: "protocol",
    aliases: ["Transmission Control Protocol"],
    summary:
      "Protocolo de transporte orientado a conexion que ofrece un flujo de bytes fiable y ordenado sobre una red que no lo es.",
    body:
      "TCP convierte el servicio no fiable de IP en un flujo de bytes fiable, ordenado y sin duplicados. Lo consigue con numeros de secuencia, confirmaciones (ACK), retransmision por timeout y una ventana deslizante.\n\n" +
      "Ademas hace control de congestion: interpreta la perdida de paquetes como senal de que la red esta saturada y reduce su ritmo de envio. Es lo que evita que Internet colapse cuando muchos flujos compiten por el mismo enlace.\n\n" +
      "El precio de esas garantias es latencia: establecer la conexion cuesta un *three-way handshake*, y un paquete perdido bloquea la entrega de los que van detras (*head-of-line blocking*).",
    sources: ["rfc9293"],
  },
  {
    slug: "udp",
    name: "UDP",
    kind: "protocol",
    aliases: ["User Datagram Protocol"],
    summary:
      "Protocolo de transporte sin conexion: anade puertos y una suma de comprobacion a IP, y nada mas.",
    body:
      "UDP es casi una capa vacia sobre IP: aporta puertos para multiplexar aplicaciones y un checksum opcional, sin conexion, sin retransmision y sin control de congestion.\n\n" +
      "Esa ausencia de garantias es una ventaja cuando la latencia importa mas que la fiabilidad, o cuando la aplicacion prefiere implementar sus propias reglas: DNS, video en tiempo real y QUIC lo usan por eso.",
    sources: ["rfc768"],
  },
  {
    slug: "dns",
    name: "DNS",
    kind: "protocol",
    aliases: ["Domain Name System", "Sistema de nombres de dominio"],
    summary:
      "Sistema jerarquico y distribuido que traduce nombres de dominio a direcciones IP y otros registros.",
    body:
      "DNS es una base de datos jerarquica repartida por delegacion: la raiz delega en los TLD, los TLD en los dominios registrados, y asi sucesivamente. Ningun servidor conoce el arbol completo.\n\n" +
      "Las consultas viajan normalmente en UDP por ser mas baratas, y caen a TCP cuando la respuesta no cabe o se necesita una transferencia de zona. El cacheo con TTL es lo que hace el sistema viable a escala de Internet.",
    sources: ["rfc1035"],
  },
  {
    slug: "http",
    name: "HTTP",
    kind: "protocol",
    aliases: ["Hypertext Transfer Protocol"],
    summary:
      "Protocolo de aplicacion peticion-respuesta, sin estado, base de la web.",
    body:
      "HTTP define un modelo peticion-respuesta sobre recursos identificados por URI, con metodos (`GET`, `POST`...), codigos de estado y cabeceras.\n\n" +
      "Es *sin estado* por diseno: cada peticion se interpreta por si sola. El estado de sesion se reconstruye por encima (cookies, tokens), lo que permite que servidores y caches intermedias escalen horizontalmente.\n\n" +
      "Sus versiones cambian el transporte, no la semantica: HTTP/1.1 sobre TCP con conexiones persistentes, HTTP/2 con multiplexado, HTTP/3 sobre QUIC (UDP).",
    sources: ["rfc9110"],
  },
  {
    slug: "tls",
    name: "TLS",
    kind: "protocol",
    aliases: ["Transport Layer Security", "SSL"],
    summary:
      "Protocolo que anade confidencialidad, integridad y autenticacion del servidor a una conexion de transporte.",
    body:
      "TLS se intercala entre el transporte y la aplicacion: negocia claves con criptografia asimetrica, autentica al servidor mediante certificados X.509 y despues cifra el trafico con criptografia simetrica.\n\n" +
      "TLS 1.3 recorta el handshake a un solo round-trip y elimina los algoritmos heredados que hacian negociables configuraciones debiles. `https` no es otro protocolo: es HTTP dentro de TLS.",
    sources: ["rfc8446"],
  },
  {
    slug: "kernel",
    name: "Kernel",
    kind: "abstract_concept",
    aliases: ["Nucleo", "Nucleo del sistema operativo"],
    summary:
      "Componente del sistema operativo que se ejecuta en modo privilegiado y media todo acceso al hardware.",
    body:
      "El kernel es la unica parte del sistema que corre con privilegios completos. Gestiona memoria, planifica la CPU entre procesos y expone el hardware a traves de llamadas al sistema.\n\n" +
      "La frontera entre modo usuario y modo kernel es la que hace posible el aislamiento: un proceso no puede tocar la memoria de otro ni hablar con un dispositivo salvo pidiendoselo al kernel.",
    sources: ["tanenbaum-os", "kernel-docs"],
  },
  {
    slug: "process",
    name: "Proceso",
    kind: "abstract_concept",
    aliases: ["Process"],
    summary:
      "Instancia en ejecucion de un programa, con su propio espacio de direcciones y contexto.",
    body:
      "Un proceso es un programa en ejecucion mas todo el estado que el kernel le asocia: espacio de direcciones virtual, descriptores de fichero, hilos, credenciales.\n\n" +
      "Es la unidad basica de aislamiento y de reparto de recursos: dos procesos no comparten memoria salvo que lo pidan explicitamente, y el planificador reparte CPU entre ellos.",
    sources: ["tanenbaum-os"],
  },
  {
    slug: "linux",
    name: "Linux",
    kind: "operating_system",
    aliases: ["Kernel Linux", "GNU/Linux"],
    summary:
      "Kernel monolitico y modular de tipo Unix, libre, dominante en servidores y sistemas embebidos.",
    body:
      "Linux es un kernel monolitico: los drivers y subsistemas corren en el mismo espacio de direcciones privilegiado, aunque se cargan y descargan como modulos.\n\n" +
      "Su interfaz de llamadas al sistema es estable hacia el espacio de usuario, lo que ha permitido que ecosistemas enteros (distribuciones, contenedores, Android) se apoyen en el sin reescribirse en cada version.",
    sources: ["kernel-docs"],
  },
  {
    slug: "namespace",
    name: "Namespace de Linux",
    kind: "abstract_concept",
    aliases: ["Linux namespace", "Espacio de nombres"],
    summary:
      "Mecanismo del kernel que da a un grupo de procesos su propia vista de un recurso global del sistema.",
    body:
      "Un namespace particiona un recurso global del kernel (PIDs, puntos de montaje, interfaces de red, hostname, usuarios) para que un grupo de procesos vea su propia instancia.\n\n" +
      "Es la mitad *aislamiento* de los contenedores: dentro de su namespace de PIDs, un proceso puede ser el PID 1 y no ver nada del resto del sistema.",
    sources: ["man-namespaces"],
  },
  {
    slug: "cgroups",
    name: "cgroups",
    kind: "abstract_concept",
    aliases: ["Control groups", "Grupos de control"],
    summary:
      "Mecanismo del kernel Linux que mide y limita los recursos que puede consumir un grupo de procesos.",
    body:
      "Los cgroups organizan procesos en una jerarquia y aplican a cada nodo controladores que contabilizan y limitan CPU, memoria, E/S de bloque o numero de PIDs.\n\n" +
      "Son la mitad *cuota* de los contenedores: los namespaces deciden que ve un proceso, los cgroups cuanto puede consumir.",
    sources: ["man-cgroups"],
  },
  {
    slug: "container",
    name: "Contenedor",
    kind: "abstract_concept",
    aliases: ["Container"],
    summary:
      "Conjunto de procesos aislados que comparten el kernel del anfitrion pero ven su propio sistema de ficheros y recursos.",
    body:
      "Un contenedor no es una maquina virtual: no hay hardware emulado ni kernel propio. Son procesos normales del anfitrion a los que el kernel ha recortado la vista y los recursos.\n\n" +
      "De ahi sus dos consecuencias practicas: arrancan en milisegundos (no hay que arrancar un sistema operativo) y el aislamiento es mas fino que el de un hipervisor, porque el kernel es compartido.",
    sources: ["docker-docs", "man-namespaces"],
  },
  {
    slug: "docker",
    name: "Docker",
    kind: "tool",
    summary:
      "Plataforma que empaqueta, distribuye y ejecuta aplicaciones como contenedores mediante imagenes en capas.",
    body:
      "Docker popularizo los contenedores no inventando el aislamiento (ya estaba en el kernel) sino dandole un formato de empaquetado y distribucion: imagenes en capas, un `Dockerfile` reproducible y registros publicos.\n\n" +
      "Su aportacion real es el flujo de trabajo: construir una imagen una vez y ejecutarla igual en desarrollo, CI y produccion.",
    sources: ["docker-docs"],
  },
  {
    slug: "git",
    name: "Git",
    kind: "tool",
    summary:
      "Sistema de control de versiones distribuido que modela la historia como un grafo aciclico dirigido de commits.",
    body:
      "Git es distribuido: cada clon contiene la historia completa, y no hay un servidor con un papel especial mas alla del acuerdo del equipo.\n\n" +
      "Internamente es un almacen de objetos direccionados por el hash de su contenido (blobs, arboles, commits, etiquetas). Ramas y etiquetas son solo punteros a un commit, y de ahi que crear una rama sea instantaneo.",
    sources: ["pro-git"],
  },
  {
    slug: "commit",
    name: "Commit",
    kind: "abstract_concept",
    summary:
      "Instantanea inmutable del arbol de ficheros junto con sus metadatos y referencias a los commits padre.",
    body:
      "Un commit guarda el arbol completo del proyecto en ese instante, quien lo creo y cuando, un mensaje, y los identificadores de sus padres.\n\n" +
      "Su identificador es el hash de todo ese contenido, padres incluidos: cambiar cualquier cosa de la historia cambia el hash de todo lo que viene despues. Eso es lo que hace la historia verificable, y lo que explica que reescribirla obligue a forzar el push.",
    sources: ["pro-git"],
  },
  {
    slug: "dag",
    name: "Grafo aciclico dirigido",
    kind: "abstract_concept",
    aliases: ["DAG", "Directed acyclic graph"],
    summary:
      "Grafo dirigido sin ciclos: permite ordenar sus nodos de forma que toda arista apunte hacia adelante.",
    body:
      "Un DAG es un grafo dirigido en el que no existe ningun camino que vuelva al nodo de partida. La consecuencia util es que admite orden topologico.\n\n" +
      "Aparece en cuanto se modelan dependencias: historias de commits, planificacion de tareas, grafos de compilacion. En esta plataforma es tambien la forma que deben tener las relaciones de tipo `requires`, y es la razon de que exista una regla de validacion que detecte ciclos.",
    sources: ["clrs"],
  },
  {
    slug: "sha-1",
    name: "SHA-1",
    kind: "algorithm",
    aliases: ["Secure Hash Algorithm 1"],
    summary:
      "Funcion de hash criptografico de 160 bits, hoy rota frente a colisiones deliberadas.",
    body:
      "SHA-1 produce un resumen de 160 bits a partir de una entrada de longitud arbitraria. Durante anos se considero segura, hasta que en 2017 se demostraron colisiones practicas (SHAttered).\n\n" +
      "Sigue siendo aceptable como identificador de contenido frente a errores accidentales, que es como Git la uso originalmente, pero no como garantia frente a un atacante. Git ha ido migrando su almacen hacia SHA-256 por ese motivo.",
    sources: ["rfc3174"],
  },
  {
    slug: "python",
    name: "Python",
    kind: "language",
    summary:
      "Lenguaje de proposito general, interpretado y de tipado dinamico, con enfasis en la legibilidad.",
    body:
      "Python prioriza que el codigo se lea facilmente: sintaxis con indentacion significativa, tipado dinamico y una biblioteca estandar amplia.\n\n" +
      "Su implementacion de referencia, CPython, es un interprete de bytecode escrito en C. Eso explica tanto su facilidad para envolver bibliotecas nativas como su coste en rendimiento frente a lenguajes compilados.",
    sources: ["python-docs"],
  },
  {
    slug: "c",
    name: "C",
    kind: "language",
    summary:
      "Lenguaje compilado de bajo nivel con acceso directo a memoria, usado para escribir sistemas operativos.",
    body:
      "C ofrece abstracciones minimas sobre la maquina: punteros, aritmetica de direcciones, gestion manual de memoria y practicamente ninguna comprobacion en tiempo de ejecucion.\n\n" +
      "Esa cercania al hardware, junto con una ABI estable, es la razon de que kernels, interpretes y bibliotecas de sistema se escriban en C, y tambien de que los errores de memoria sean su problema historico.",
    sources: ["c-std"],
  },
];

export const relations: SeedRelation[] = [
  // --- requires: dependencias duras. Debe quedar aciclico. ---
  { source: "tcp", type: "requires", target: "ip" },
  { source: "udp", type: "requires", target: "ip" },
  { source: "http", type: "requires", target: "tcp" },
  { source: "tls", type: "requires", target: "tcp" },
  { source: "dns", type: "requires", target: "udp" },
  { source: "docker", type: "requires", target: "linux" },
  { source: "container", type: "requires", target: "namespace" },
  { source: "container", type: "requires", target: "cgroups" },
  { source: "process", type: "requires", target: "kernel" },

  // --- uses: se apoya en, sin ser imprescindible. ---
  { source: "http", type: "uses", target: "tls" },
  { source: "http", type: "uses", target: "dns" },
  { source: "dns", type: "uses", target: "tcp" },
  { source: "docker", type: "uses", target: "namespace" },
  { source: "docker", type: "uses", target: "cgroups" },
  { source: "container", type: "uses", target: "process" },
  { source: "linux", type: "uses", target: "c" },
  { source: "python", type: "uses", target: "c" },
  { source: "git", type: "uses", target: "sha-1" },
  { source: "git", type: "uses", target: "dag" },

  // --- implements: encarnacion concreta de algo abstracto. ---
  { source: "ipv4", type: "implements", target: "ip" },
  { source: "ipv6", type: "implements", target: "ip" },
  { source: "linux", type: "implements", target: "kernel" },
  { source: "docker", type: "implements", target: "container" },

  // --- part_of: composicion. ---
  { source: "namespace", type: "part_of", target: "linux" },
  { source: "cgroups", type: "part_of", target: "linux" },
  { source: "commit", type: "part_of", target: "git" },

  // --- compares_with: simetrico, admite ciclos por definicion. ---
  { source: "tcp", type: "compares_with", target: "udp" },
  { source: "python", type: "compares_with", target: "c" },

  // --- succeeds: one-to-one, sucesion de estandares. ---
  { source: "ipv6", type: "succeeds", target: "ipv4" },
];
