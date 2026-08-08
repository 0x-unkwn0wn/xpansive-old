/**
 * DATOS DEL DOMINIO "cs" (informatica).
 *
 * Este es el unico fichero del backend que sabe que existen TCP, Docker o Git.
 * Es deliberadamente datos puros, sin acceso a base de datos: el motor
 * (engine/, validation/) no importa nada de aqui. Sembrar otro dominio
 * consiste en escribir otro fichero como este.
 */
import type {
  Cardinality,
  LearningPathConceptRole,
  RelationSemanticDirection,
  RelationSemanticGroup,
  SourceType,
  UserRole,
} from "../../db/schema.js";

export interface SeedUser {
  username: string;
  email: string;
  role: UserRole;
}

export interface SeedConceptKind {
  code: string;
  label: string;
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
  /**
   * Semantica del tipo (0028). Se declara aqui porque una base recien migrada no
   * tiene tipos que rellenar: el backfill de la migracion es para las que ya
   * existen, y el vocabulario de una instalacion nueva nace de este fichero.
   *
   * Los valores por defecto son los prudentes de la columna — un tipo sin
   * declarar no participa en dependencias ni en aprendizaje — para que anadir un
   * verbo no cambie en silencio los prerrequisitos de nada.
   */
  group?: RelationSemanticGroup;
  direction?: RelationSemanticDirection;
  weight?: number;
  inDependencies?: boolean;
  inLearning?: boolean;
  inSimilarity?: boolean;
  displayPriority?: number;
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
  /** Una arista retirada sigue en el historial, pero no afirma el estado actual. */
  status?: "published" | "deprecated";
}

export interface SeedLearningPath {
  slug: string;
  title: string;
  description: string;
  status: "draft" | "published";
  blocks: Array<{
    title: string;
    /** Introduccion editorial breve: por que abrir estos conceptos ahora. */
    intro: string;
    concepts: Array<{
      slug: string;
      role: LearningPathConceptRole;
      /**
       * Por que ESTE concepto en ESTA ruta. Opcional: la mayoria de los usos no
       * necesitan encuadre, y uno vacio se lee mejor que uno de relleno.
       *
       * Es lo unico del enlace que pertenece a la ruta — el concepto lo comparten
       * todas las que lo estudien.
       */
      context?: string;
    }>;
  }>;
}

export const domainCode = "cs";
export const domainName = "Informatica";

/**
 * Usuarios de prueba, con los tres roles representados. La contrasena no se
 * declara aqui: este fichero son datos del dominio y no debe saber nada de como
 * se entra. La pone el sembrador, igual para todos (ver seed.ts).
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
 * Clasificaciones.
 *
 * Todas del catalogo comun desde la 0014. Hasta entonces se repartian entre
 * genericas del motor y propias de "cs" —"operating_system" y "language" eran de
 * informatica, "protocol" y "algorithm" se compartian— y ese reparto habia que
 * defenderlo caso por caso. Se disolvio con el motivo que lo exigia: si un
 * concepto no pertenece a un dominio, tampoco puede pertenecer a uno la etiqueta
 * que lo clasifica.
 *
 * Lo que el seed sigue debiendo es no declarar ninguna que no use, y eso lo fija
 * `csDomain.test.ts`.
 */
export const conceptKinds: SeedConceptKind[] = [
  { code: "abstract_concept", label: "Concepto abstracto" },
  { code: "protocol", label: "Protocolo" },
  { code: "tool", label: "Herramienta" },
  { code: "algorithm", label: "Algoritmo" },
  { code: "operating_system", label: "Sistema operativo" },
  { code: "language", label: "Lenguaje de programacion" },
];

/**
 * Tipos de relacion. Del motor, como todos desde la 0014: "requiere", "utiliza" o
 * "implementa" no son nociones de informatica, sirven igual para biologia o
 * derecho. Ya no existe la alternativa de declarar uno propio de un dominio.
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
    group: "dependency",
    direction: "forward",
    weight: 1,
    inDependencies: true,
    inLearning: true,
    displayPriority: 10,
  },
  {
    code: "required_by",
    label: "Es requerido por",
    inverse: "requires",
    isTransitive: true,
    allowCycles: false,
    group: "dependency",
    direction: "backward",
    weight: 1,
    inDependencies: true,
    inLearning: true,
    displayPriority: 15,
  },
  {
    code: "uses",
    label: "Utiliza",
    allowCycles: false,
    group: "dependency",
    direction: "forward",
    weight: 0.8,
    inDependencies: true,
    inLearning: true,
    displayPriority: 20,
  },
  {
    code: "implements",
    label: "Implementa",
    allowCycles: false,
    group: "architecture",
    direction: "forward",
    weight: 0.8,
    inDependencies: true,
    inLearning: true,
    displayPriority: 18,
  },
  {
    code: "part_of",
    label: "Es parte de",
    isTransitive: true,
    allowCycles: false,
    group: "architecture",
    direction: "forward",
    weight: 0.9,
    inDependencies: true,
    inLearning: true,
    displayPriority: 12,
  },
  {
    code: "runs_on",
    label: "Se ejecuta sobre",
    inverse: "hosts",
    allowCycles: false,
    group: "dependency",
    direction: "forward",
    weight: 0.9,
    inDependencies: true,
    inLearning: true,
    displayPriority: 25,
  },
  {
    code: "hosts",
    label: "Aloja la ejecucion de",
    inverse: "runs_on",
    allowCycles: false,
    group: "dependency",
    direction: "backward",
    weight: 0.9,
    inDependencies: true,
    inLearning: true,
    displayPriority: 30,
  },
  {
    code: "produces",
    label: "Produce",
    inverse: "produced_by",
    allowCycles: false,
    group: "effect",
    direction: "backward",
    weight: 0.4,
    displayPriority: 45,
  },
  {
    code: "produced_by",
    label: "Es producido por",
    inverse: "produces",
    allowCycles: false,
    group: "effect",
    direction: "forward",
    weight: 0.4,
    displayPriority: 46,
  },
  {
    // Encapsular ordena el aprendizaje sin ser una dependencia tecnica: TCP no
    // deja de funcionar porque nadie lo encapsule, pero saber que transporta
    // ayuda a entenderlo.
    code: "encapsulates",
    label: "Encapsula",
    inverse: "encapsulated_by",
    allowCycles: false,
    group: "architecture",
    direction: "backward",
    weight: 0.6,
    inLearning: true,
    displayPriority: 35,
  },
  {
    code: "encapsulated_by",
    label: "Es encapsulado por",
    inverse: "encapsulates",
    allowCycles: false,
    group: "architecture",
    direction: "forward",
    weight: 0.6,
    inLearning: true,
    displayPriority: 36,
  },
  {
    code: "secures",
    label: "Protege",
    inverse: "secured_by",
    allowCycles: false,
    group: "effect",
    direction: "backward",
    weight: 0.4,
    displayPriority: 50,
  },
  {
    code: "secured_by",
    label: "Es protegido por",
    inverse: "secures",
    allowCycles: false,
    group: "effect",
    direction: "forward",
    weight: 0.4,
    displayPriority: 51,
  },
  {
    code: "exposes",
    label: "Expone",
    inverse: "exposed_by",
    allowCycles: false,
    group: "architecture",
    direction: "backward",
    weight: 0.5,
    displayPriority: 40,
  },
  {
    code: "exposed_by",
    label: "Es expuesto por",
    inverse: "exposes",
    allowCycles: false,
    group: "architecture",
    direction: "forward",
    weight: 0.5,
    displayPriority: 41,
  },
  {
    code: "alternative_to",
    label: "Es alternativa a",
    isSymmetric: true,
    allowCycles: true,
    group: "comparison",
    direction: "peer",
    weight: 0.3,
    displayPriority: 60,
  },
  {
    code: "compares_with",
    label: "Se compara con",
    isSymmetric: true,
    allowCycles: true,
    group: "comparison",
    direction: "peer",
    weight: 0.3,
    displayPriority: 61,
  },
  {
    // Sucesion de estandares: cada version tiene como maximo una predecesora
    // y una sucesora directa, de ahi el one-to-one.
    code: "succeeds",
    label: "Sucede a",
    inverse: "preceded_by",
    allowCycles: false,
    cardinality: "one-to-one",
    group: "sequence",
    direction: "forward",
    weight: 0.5,
    inLearning: true,
    displayPriority: 55,
  },
  {
    code: "preceded_by",
    label: "Es precedido por",
    inverse: "succeeds",
    allowCycles: false,
    cardinality: "one-to-one",
    group: "sequence",
    direction: "backward",
    weight: 0.5,
    inLearning: true,
    displayPriority: 56,
  },
  {
    /*
     * Dos fichas que nombran practicamente lo mismo (0028).
     *
     * NO es "es alternativa a" (dos cosas distintas entre las que se elige) ni
     * "se compara con" (dos cosas que se contrastan), y no sustituye a
     * `aliases`, que son los nombres alternativos de UN concepto. Es editorial y
     * nadie la deduce: dos conceptos con vecinos identicos siguen siendo dos
     * hasta que una persona firme que son el mismo, y esa firma pasa por
     * revision como cualquier otra arista.
     *
     * Se declara sin instancias: no hay ninguna equivalencia que afirmar en el
     * dataset actual, y afirmar una por tener el tipo seria justo lo que el tipo
     * no debe usarse para.
     */
    code: "equivalent_to",
    label: "Es equivalente a",
    isSymmetric: true,
    isTransitive: true,
    allowCycles: true,
    group: "equivalence",
    direction: "peer",
    weight: 0.2,
    inSimilarity: false,
    displayPriority: 5,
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
  { key: "git-hash-transition", title: "Git: transición de función hash a SHA-256", url: "https://git-scm.com/docs/hash-function-transition", sourceType: "official_doc" },
  { key: "docker-docs", title: "Docker Docs: Overview", url: "https://docs.docker.com/get-started/docker-overview/", sourceType: "official_doc" },
  { key: "kernel-docs", title: "The Linux Kernel documentation", url: "https://docs.kernel.org/", sourceType: "official_doc" },
  { key: "man-namespaces", title: "namespaces(7) - Linux manual page", url: "https://man7.org/linux/man-pages/man7/namespaces.7.html", sourceType: "official_doc" },
  { key: "man-cgroups", title: "cgroups(7) - Linux manual page", url: "https://man7.org/linux/man-pages/man7/cgroups.7.html", sourceType: "official_doc" },
  { key: "pro-git", title: "Pro Git (2nd edition)", url: "https://git-scm.com/book/en/v2", citation: "Chacon, S. y Straub, B. Pro Git, 2a ed. Apress, 2014.", sourceType: "book" },
  { key: "python-docs", title: "The Python Language Reference", url: "https://docs.python.org/3/reference/", sourceType: "official_doc" },
  { key: "c-std", title: "ISO/IEC 9899:2018 - Programming languages - C", citation: "ISO/IEC 9899:2018 (C17).", sourceType: "other" },
  { key: "tanenbaum-os", title: "Modern Operating Systems", citation: "Tanenbaum, A. S. y Bos, H. Modern Operating Systems, 4a ed. Pearson, 2015.", sourceType: "book" },
  { key: "clrs", title: "Introduction to Algorithms", citation: "Cormen, T. H. et al. Introduction to Algorithms, 4a ed. MIT Press, 2022.", sourceType: "book" },
  { key: "git-internals", title: "Pro Git: Git Internals", url: "https://git-scm.com/book/en/v2/Git-Internals-Plumbing-and-Porcelain", sourceType: "official_doc" },
  { key: "git-branching", title: "Pro Git: Git Branching", url: "https://git-scm.com/book/en/v2/Git-Branching-Branches-in-a-Nutshell", sourceType: "official_doc" },
  { key: "python-execution", title: "Python documentation: Execution model", url: "https://docs.python.org/3/reference/executionmodel.html", sourceType: "official_doc" },
  { key: "python-dis", title: "Python documentation: dis — Disassembler for Python bytecode", url: "https://docs.python.org/3/library/dis.html", sourceType: "official_doc" },
  { key: "man-syscalls", title: "syscalls(2) — Linux manual page", url: "https://man7.org/linux/man-pages/man2/syscalls.2.html", sourceType: "official_doc" },
  { key: "rfc826", title: "RFC 826: An Ethernet Address Resolution Protocol", url: "https://www.rfc-editor.org/rfc/rfc826", sourceType: "rfc" },
  { key: "rfc792", title: "RFC 792: Internet Control Message Protocol", url: "https://www.rfc-editor.org/rfc/rfc792", sourceType: "rfc" },
  { key: "rfc4632", title: "RFC 4632: Classless Inter-domain Routing (CIDR)", url: "https://www.rfc-editor.org/rfc/rfc4632", sourceType: "rfc" },
  { key: "rfc2131", title: "RFC 2131: Dynamic Host Configuration Protocol", url: "https://www.rfc-editor.org/rfc/rfc2131", sourceType: "rfc" },
  { key: "rfc9000", title: "RFC 9000: QUIC: A UDP-Based Multiplexed and Secure Transport", url: "https://www.rfc-editor.org/rfc/rfc9000", sourceType: "rfc" },
  { key: "rfc9114", title: "RFC 9114: HTTP/3", url: "https://www.rfc-editor.org/rfc/rfc9114", sourceType: "rfc" },
  { key: "rfc3986", title: "RFC 3986: Uniform Resource Identifier (URI): Generic Syntax", url: "https://www.rfc-editor.org/rfc/rfc3986", sourceType: "rfc" },
  { key: "rfc5280", title: "RFC 5280: Internet X.509 Public Key Infrastructure Certificate and CRL Profile", url: "https://www.rfc-editor.org/rfc/rfc5280", sourceType: "rfc" },
  { key: "dockerfile-docs", title: "Dockerfile reference", url: "https://docs.docker.com/reference/dockerfile/", sourceType: "official_doc" },
  { key: "docker-storage", title: "Docker storage drivers: images and layers", url: "https://docs.docker.com/engine/storage/drivers/", sourceType: "official_doc" },
  { key: "docker-volumes", title: "Docker Docs: Volumes", url: "https://docs.docker.com/engine/storage/volumes/", sourceType: "official_doc" },
  { key: "docker-registry", title: "Docker Docs: Registry", url: "https://docs.docker.com/registry/", sourceType: "official_doc" },
  { key: "compose-spec", title: "Compose Specification", url: "https://docs.docker.com/compose/compose-file/", sourceType: "official_doc" },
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
    slug: "port",
    name: "Puerto de red",
    kind: "abstract_concept",
    aliases: ["Puerto TCP/UDP", "Network port"],
    summary:
      "Identificador numerico que permite dirigir una comunicacion de transporte a un servicio concreto dentro de una maquina.",
    body:
      "Una direccion IP identifica una interfaz de red, pero no dice que programa debe recibir los datos. TCP y UDP resuelven esa segunda parte con numeros de puerto de 16 bits: cada segmento o datagrama lleva un puerto de origen y otro de destino.\n\n" +
      "El sistema operativo combina protocolo, direcciones y puertos para entregar el trafico al socket correcto. Algunos numeros estan asociados por convencion a servicios conocidos, como 80 para HTTP y 443 para HTTPS, aunque una aplicacion puede escuchar en otros.",
    sources: ["rfc9293", "rfc768"],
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
    slug: "filesystem",
    name: "Sistema de ficheros",
    kind: "abstract_concept",
    aliases: ["Filesystem"],
    summary:
      "Modelo jerarquico con el que un sistema operativo organiza, nombra y persiste datos como ficheros y directorios.",
    body:
      "Un sistema de ficheros presenta el almacenamiento como una jerarquia de directorios y ficheros, con nombres, permisos y metadatos. El kernel traduce operaciones como abrir, leer o escribir a las reglas del formato concreto y al dispositivo que guarda los bloques.\n\n" +
      "Los procesos acceden a esa jerarquia mediante descriptores de fichero. En Linux, los namespaces de montaje pueden dar a distintos grupos de procesos vistas diferentes del mismo arbol, una propiedad esencial para que un contenedor tenga su propio entorno sin necesitar otro kernel.",
    sources: ["tanenbaum-os", "kernel-docs"],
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
    slug: "container-image",
    name: "Imagen de contenedor",
    kind: "abstract_concept",
    aliases: ["Container image", "Imagen Docker"],
    summary:
      "Paquete inmutable y distribuible de capas que contiene el sistema de ficheros y la configuracion necesarios para iniciar un contenedor.",
    body:
      "Una imagen de contenedor es una plantilla de solo lectura formada por capas. Cada capa registra cambios sobre el sistema de ficheros anterior, lo que permite compartir contenido entre imagenes y descargar solamente lo que falta.\n\n" +
      "Al iniciar un contenedor, el runtime monta esas capas y anade encima una capa escribible propia de la ejecucion. La imagen tambien declara metadatos como el comando inicial, variables y puertos, de modo que el mismo artefacto pueda moverse entre desarrollo, integracion y produccion.",
    sources: ["docker-docs"],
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
    slug: "sha-256",
    name: "SHA-256",
    kind: "algorithm",
    aliases: ["Secure Hash Algorithm 256-bit"],
    summary:
      "Funcion de hash criptografico de 256 bits elegida por Git como formato de objetos alternativo a SHA-1.",
    body:
      "SHA-256 produce un resumen de 256 bits y pertenece a la familia SHA-2. Ofrece un espacio de salida mayor y una resistencia a colisiones muy superior a SHA-1, sin las roturas practicas conocidas de este ultimo.\n\n" +
      "Git permite crear repositorios cuyo formato de objetos usa SHA-256 en lugar de SHA-1. En esos repositorios cambian tanto los identificadores de los objetos como las referencias internas entre commits, arboles y etiquetas. La transicion se plantea por repositorio y mantiene mecanismos de compatibilidad; no convierte automaticamente todos los repositorios existentes.",
    sources: ["git-hash-transition"],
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
  {
    slug: "repository",
    name: "Repositorio",
    kind: "abstract_concept",
    summary: "Almacen que conserva los objetos, referencias y configuracion con los que Git representa un proyecto y toda su historia.",
    body: "Un repositorio Git combina una base de datos de objetos con referencias que permiten encontrar commits concretos. En un repositorio normal, el directorio de trabajo contiene los archivos visibles y `.git` guarda la historia, el indice y la configuracion.\n\nComo cada clon contiene esa base de datos, el servidor remoto es un punto de intercambio acordado y no la unica copia de la historia.",
    sources: ["git-internals"],
  },
  {
    slug: "branch",
    name: "Rama de Git",
    kind: "abstract_concept",
    summary: "Referencia movil que identifica el commit situado en la punta de una linea de trabajo dentro de un repositorio Git.",
    body: "Una rama de Git no copia archivos ni commits: es una referencia ligera que guarda el identificador de un commit. Al crear un commit, la rama activa avanza hasta el nuevo objeto y `HEAD` permite saber cual es esa rama.\n\nEste modelo explica por que crear y cambiar de rama es barato, y por que una historia divergente puede reunirse mediante un merge o reescribirse mediante un rebase.",
    sources: ["git-branching"],
  },
  {
    slug: "staging-area",
    name: "Area de preparacion de Git",
    kind: "abstract_concept",
    aliases: ["Indice de Git", "Git index"],
    summary: "Estado intermedio donde Git prepara el arbol exacto que formara parte del siguiente commit, separado del directorio de trabajo.",
    body: "El area de preparacion, almacenada normalmente en el archivo `index`, describe el contenido que tendra el proximo commit. `git add` copia al indice la version elegida de cada ruta, no una orden vaga de incluir el archivo mas adelante.\n\nLa separacion entre directorio de trabajo, indice y ultimo commit permite construir una instantanea parcial y revisar exactamente que se publicara antes de crearla.",
    sources: ["git-internals"],
  },
  {
    slug: "merge",
    name: "Merge de Git",
    kind: "algorithm",
    aliases: ["Fusion de Git"],
    summary: "Operacion que integra historias divergentes y, cuando es necesario, crea un commit con mas de un commit padre.",
    body: "Git puede integrar una rama moviendo una referencia cuando la historia permite un avance directo, o calculando una fusion de tres vias entre las dos puntas y su ancestro comun. Si ambas lineas cambiaron de forma incompatible la misma region, la decision queda en manos de la persona.\n\nUna fusion no borra la divergencia: el commit resultante conserva como padres las historias reunidas y hace explicita su topologia en el DAG.",
    sources: ["git-branching"],
  },
  {
    slug: "rebase",
    name: "Rebase de Git",
    kind: "algorithm",
    aliases: ["Rebase"],
    summary: "Operacion que reconstruye una secuencia de cambios sobre una base distinta y crea commits nuevos con una historia lineal equivalente.",
    body: "Un rebase localiza los cambios introducidos desde un ancestro comun y los vuelve a aplicar sobre otro commit base. Como los padres forman parte del contenido de un commit, los commits reconstruidos reciben identificadores nuevos aunque el resultado de los archivos sea equivalente.\n\nLa operacion simplifica la topologia antes de integrar trabajo, pero reescribe historia. Aplicarla sobre commits que otras personas ya usan obliga a coordinar referencias divergentes.",
    sources: ["git-branching"],
  },
  {
    slug: "source-code",
    name: "Codigo fuente",
    kind: "abstract_concept",
    summary: "Representacion textual de un programa escrita en un lenguaje y destinada a ser traducida o ejecutada por una implementacion.",
    body: "El codigo fuente expresa instrucciones y estructuras siguiendo la sintaxis y la semantica de un lenguaje de programacion. No es por si solo un proceso ejecutable: una implementacion debe analizarlo y convertirlo a una forma que pueda evaluar.\n\nSegun el entorno, esa transformacion puede producir codigo maquina, una representacion intermedia como bytecode o una combinacion de compilacion e interpretacion.",
    sources: ["python-execution"],
  },
  {
    slug: "compiler",
    name: "Compilador",
    kind: "tool",
    summary: "Programa que traduce codigo de un lenguaje a otra representacion y detecta durante el proceso determinadas clases de errores.",
    body: "Un compilador analiza el texto de entrada, construye representaciones internas y genera una salida equivalente para otra maquina o nivel de abstraccion. La salida puede ser codigo maquina, ensamblador o bytecode.\n\nCompilar no implica necesariamente producir un ejecutable nativo ni ejecutar una sola vez: CPython compila modulos Python a bytecode antes de que su bucle de evaluacion interprete las instrucciones resultantes.",
    sources: ["python-docs", "python-dis"],
  },
  {
    slug: "interpreter",
    name: "Interprete",
    kind: "tool",
    summary: "Programa que ejecuta una representacion de otro programa manteniendo el estado necesario para evaluar sus instrucciones.",
    body: "Un interprete lee instrucciones de un lenguaje o de una representacion intermedia y aplica su semantica durante la ejecucion. Puede incluir antes una fase de compilacion, por lo que interpretado y compilado no son categorias mutuamente excluyentes.\n\nEl interprete administra marcos de ejecucion, nombres y excepciones, pero sigue siendo un proceso normal: solicita memoria, archivos y otros recursos al sistema operativo.",
    sources: ["python-execution"],
  },
  {
    slug: "bytecode",
    name: "Bytecode",
    kind: "abstract_concept",
    summary: "Representacion intermedia compacta de instrucciones diseñada para una maquina virtual o un interprete, no para una CPU concreta.",
    body: "El bytecode ocupa una posicion entre el codigo fuente y las instrucciones nativas. Una implementacion puede generarlo despues del analisis sintactico y ejecutarlo mediante un bucle que decodifica cada operacion.\n\nEn CPython es un detalle de implementacion que puede cambiar entre versiones. El modulo `dis` permite inspeccionarlo y observar operaciones de carga, llamada, salto y retorno sin confundirlo con una especificacion estable del lenguaje Python.",
    sources: ["python-dis"],
  },
  {
    slug: "cpython",
    name: "CPython",
    kind: "tool",
    summary: "Implementacion de referencia de Python, escrita principalmente en C, que compila el codigo a bytecode y despues lo ejecuta.",
    body: "CPython implementa el lenguaje Python mediante un compilador, un interprete de bytecode, un recolector de memoria y una biblioteca de objetos escritos principalmente en C. Su ejecutable crea el proceso dentro del que vive el programa Python.\n\nEsta arquitectura explica por que extensiones nativas pueden llamar a bibliotecas C y por que determinados comportamientos de rendimiento pertenecen a CPython, no necesariamente a todas las implementaciones del lenguaje.",
    sources: ["python-docs", "python-dis"],
  },
  {
    slug: "system-call",
    name: "Llamada al sistema",
    kind: "abstract_concept",
    aliases: ["Syscall"],
    summary: "Interfaz controlada mediante la que un proceso solicita al kernel operaciones privilegiadas como leer archivos o crear procesos.",
    body: "Una llamada al sistema cruza la frontera entre modo usuario y modo kernel. El proceso prepara argumentos, ejecuta el mecanismo de entrada correspondiente a la arquitectura y espera que el kernel valide permisos y realice la operacion.\n\nFunciones de biblioteca como abrir un archivo pueden envolver una o varias llamadas al sistema. La frontera mantiene el aislamiento porque el programa no accede directamente al disco, a la red ni a la memoria de otro proceso.",
    sources: ["man-syscalls", "kernel-docs"],
  },
  {
    slug: "virtual-memory",
    name: "Memoria virtual",
    kind: "abstract_concept",
    summary: "Abstraccion que proporciona a cada proceso un espacio de direcciones propio y que el kernel traduce a memoria fisica u otros respaldos.",
    body: "La memoria virtual separa las direcciones que usa un programa de las ubicaciones fisicas reales. Las tablas de paginas y la unidad de gestion de memoria traducen accesos, aplican permisos y permiten compartir regiones de forma controlada.\n\nGracias a esta capa, dos procesos pueden usar la misma direccion virtual sin apuntar al mismo contenido, y un acceso fuera de las regiones autorizadas provoca una excepcion en vez de modificar memoria arbitraria.",
    sources: ["tanenbaum-os"],
  },
  {
    slug: "packet",
    name: "Paquete de red",
    kind: "abstract_concept",
    summary: "Unidad de datos de la capa de red que lleva una cabecera IP y una carga a traves de una o varias redes interconectadas.",
    body: "Un paquete IP contiene direcciones de origen y destino, informacion de control y una carga que normalmente pertenece a un protocolo de transporte. Los routers examinan su cabecera para elegir el siguiente salto, sin necesitar comprender la aplicacion.\n\nDurante el recorrido el paquete puede viajar dentro de tramas diferentes en cada enlace. Esa separacion permite que IP conecte tecnologias locales heterogeneas manteniendo un formato comun de extremo a extremo.",
    sources: ["rfc791", "rfc8200"],
  },
  {
    slug: "frame",
    name: "Trama de red",
    kind: "abstract_concept",
    summary: "Unidad transmitida por una tecnologia de enlace local que envuelve un paquete con direcciones y control propios del enlace.",
    body: "Una trama transporta datos entre nodos del mismo enlace. En Ethernet incluye direcciones MAC, un identificador del protocolo encapsulado y una comprobacion de errores, ademas de la carga que suele ser un paquete IP.\n\nLa trama se reemplaza en cada salto entre redes: un router extrae el paquete recibido y lo encapsula en una trama apropiada para el siguiente enlace. Por eso las direcciones MAC no identifican el recorrido completo por Internet.",
    sources: ["rfc826"],
  },
  {
    slug: "ip-address",
    name: "Direccion IP",
    kind: "abstract_concept",
    summary: "Identificador asignado a una interfaz dentro del espacio de direccionamiento IP, compuesto por una parte de red y otra de interfaz.",
    body: "Una direccion IP permite identificar el origen o destino de un paquete y situarlo dentro de un prefijo de red. No identifica necesariamente a una maquina para siempre: puede cambiar, coexistir con otras direcciones o ser traducida por un dispositivo NAT.\n\nEl prefijo asociado determina que destinos se consideran directamente alcanzables y cuales deben enviarse a un router. IPv4 usa 32 bits e IPv6 usa 128 bits para esta representacion.",
    sources: ["rfc791", "rfc8200", "rfc4632"],
  },
  {
    slug: "subnet",
    name: "Subred IP",
    kind: "abstract_concept",
    aliases: ["Prefijo de red"],
    summary: "Conjunto de direcciones IP que comparten un prefijo y para las que una interfaz dispone normalmente de una ruta comun.",
    body: "Una subred se expresa con una direccion de red y una longitud de prefijo, como `192.0.2.0/24`. Los bits del prefijo identifican el bloque y los restantes distinguen direcciones dentro de el.\n\nEl equipo compara el destino con sus prefijos para decidir si puede entregarlo por un enlace local o debe usar otro siguiente salto. CIDR permite asignar y anunciar bloques sin depender de las antiguas clases fijas.",
    sources: ["rfc4632"],
  },
  {
    slug: "routing-table",
    name: "Tabla de rutas",
    kind: "abstract_concept",
    summary: "Conjunto de prefijos y siguientes saltos que un sistema consulta para decidir por que interfaz enviar cada paquete IP.",
    body: "Cada entrada de una tabla de rutas asocia un prefijo de destino con una interfaz, un siguiente salto y, segun el sistema, una metrica. Cuando varias entradas coinciden se elige normalmente el prefijo mas largo, porque expresa la ruta mas especifica.\n\nLa tabla puede contener rutas conectadas, configuradas manualmente o aprendidas mediante protocolos. Una ruta por defecto cubre los destinos para los que no existe una coincidencia mas precisa.",
    sources: ["rfc4632", "kernel-docs"],
  },
  {
    slug: "router",
    name: "Router",
    kind: "abstract_concept",
    aliases: ["Enrutador"],
    summary: "Sistema que conecta redes IP y reenvia paquetes entre interfaces de acuerdo con su tabla de rutas.",
    body: "Un router recibe una trama, extrae el paquete IP, comprueba que puede reenviarlo y consulta la direccion de destino en su tabla de rutas. Despues reduce el limite de saltos y crea una nueva trama para el siguiente enlace.\n\nEl router trabaja principalmente con prefijos y no necesita conocer la sesion de aplicacion. Esta independencia permite que una ruta de extremo a extremo atraviese equipos y tecnologias administrados por organizaciones distintas.",
    sources: ["rfc791", "rfc8200"],
  },
  {
    slug: "ethernet",
    name: "Ethernet",
    kind: "protocol",
    summary: "Familia de tecnologias de enlace que intercambia tramas identificadas por direcciones MAC dentro de una red local.",
    body: "Ethernet define el formato de trama y las reglas con las que interfaces de una red local intercambian datos. Una trama lleva direcciones MAC de origen y destino y un campo que identifica el protocolo transportado.\n\nEn redes conmutadas, los switches aprenden por que puerto se alcanza cada direccion. IP puede usar Ethernet como uno de sus enlaces, pero no depende de el y conserva sus propias direcciones y reglas de encaminamiento.",
    sources: ["rfc826"],
  },
  {
    slug: "arp",
    name: "ARP",
    kind: "protocol",
    aliases: ["Address Resolution Protocol"],
    summary: "Protocolo que resuelve una direccion IPv4 conocida a la direccion Ethernet necesaria para entregar una trama en el enlace local.",
    body: "Antes de enviar un paquete IPv4 por Ethernet, el emisor necesita saber que direccion MAC corresponde al siguiente salto. ARP difunde una consulta con la direccion IP buscada y el propietario responde con su direccion de enlace.\n\nEl resultado se guarda temporalmente en una cache para evitar una consulta por paquete. ARP solo resuelve vecinos del mismo enlace; si el destino esta en otra subred, se resuelve la MAC del router elegido.",
    sources: ["rfc826"],
  },
  {
    slug: "icmp",
    name: "ICMP",
    kind: "protocol",
    aliases: ["Internet Control Message Protocol"],
    summary: "Protocolo de control asociado a IP que comunica errores y condiciones operativas y permite herramientas de diagnostico de conectividad.",
    body: "ICMP transporta mensajes como destino inalcanzable, tiempo excedido o eco. Un router puede usarlo para informar de que no pudo reenviar un paquete, mientras herramientas como `ping` y `traceroute` aprovechan mensajes de eco o expiracion.\n\nNo convierte IP en un servicio fiable ni retransmite datos de aplicacion. Sus mensajes ayudan al origen a observar problemas en una red que, por diseño, sigue ofreciendo entrega de mejor esfuerzo.",
    sources: ["rfc792"],
  },
  {
    slug: "dhcp",
    name: "DHCP",
    kind: "protocol",
    aliases: ["Dynamic Host Configuration Protocol"],
    summary: "Protocolo cliente-servidor que asigna temporalmente configuracion de red como direccion IP, prefijo, router y servidores DNS.",
    body: "Un cliente DHCP puede incorporarse a una red sin conocer previamente su propia direccion. Intercambia mensajes para descubrir servidores, recibir una oferta, solicitarla y confirmar un arrendamiento con duracion limitada.\n\nAdemas de la direccion, las opciones entregan datos necesarios para operar, como la mascara, el router predeterminado y resolutores DNS. El protocolo automatiza la configuracion; no participa despues en el reenvio normal de cada paquete.",
    sources: ["rfc2131"],
  },
  {
    slug: "url",
    name: "URL",
    kind: "abstract_concept",
    aliases: ["Uniform Resource Locator"],
    summary: "Identificador de recurso que combina un esquema con los datos necesarios para localizarlo y acceder a el mediante un protocolo.",
    body: "Una URL es una clase de URI que indica como localizar un recurso. En una URL web, el esquema selecciona HTTP o HTTPS, la autoridad contiene el nombre y opcionalmente el puerto, y la ruta, consulta y fragmento identifican partes adicionales.\n\nEl navegador interpreta esta estructura antes de conectarse: resuelve el nombre, elige un puerto, establece el transporte y construye la peticion. La URL no es el contenido ni la conexion, sino su identificador estructurado.",
    sources: ["rfc3986"],
  },
  {
    slug: "quic",
    name: "QUIC",
    kind: "protocol",
    summary: "Protocolo de transporte seguro sobre UDP que integra TLS, multiplexa flujos y reduce el bloqueo entre ellos durante las perdidas.",
    body: "QUIC implementa conexiones fiables y seguras en espacio de usuario sobre datagramas UDP. Integra el establecimiento criptografico de TLS 1.3, identifica conexiones independientemente de la direccion y ofrece multiples flujos dentro de una conexion.\n\nLa perdida en un flujo no impide entregar datos disponibles de otros, a diferencia del bloqueo de cabeza de linea que HTTP/2 puede sufrir sobre un unico flujo TCP. HTTP/3 define su uso para la semantica HTTP.",
    sources: ["rfc9000"],
  },
  {
    slug: "http-3",
    name: "HTTP/3",
    kind: "protocol",
    summary: "Version de HTTP que conserva su semantica de mensajes pero la transporta mediante flujos QUIC en lugar de una conexion TCP.",
    body: "HTTP/3 mapea peticiones, respuestas y campos de cabecera a flujos QUIC. La semantica de metodos, recursos y codigos sigue perteneciendo a HTTP; cambia la forma de transportar y multiplexar esos mensajes.\n\nAl usar QUIC obtiene seguridad integrada y evita que la perdida de un paquete bloquee todos los flujos de la conexion. Su existencia demuestra por que HTTP no debe modelarse como dependiente universal de TCP.",
    sources: ["rfc9110", "rfc9114"],
  },
  {
    slug: "x509-certificate",
    name: "Certificado X.509",
    kind: "abstract_concept",
    summary: "Documento firmado que vincula una identidad y una clave publica bajo las reglas de una infraestructura de clave publica.",
    body: "Un certificado X.509 contiene una clave publica, nombres o identidades, un periodo de validez, un emisor y extensiones que limitan su uso. La firma del emisor permite detectar modificaciones y construir una cadena hasta una autoridad de confianza.\n\nEn TLS, el servidor presenta una cadena de certificados y demuestra que controla la clave privada correspondiente. El certificado no cifra por si solo la sesion: aporta identidad y material para autenticar el intercambio.",
    sources: ["rfc5280", "rfc8446"],
  },
  {
    slug: "certificate-authority",
    name: "Autoridad certificadora",
    kind: "abstract_concept",
    aliases: ["CA"],
    summary: "Entidad de confianza que firma certificados y permite validar el vinculo entre una identidad y una clave publica.",
    body: "Una autoridad certificadora emite certificados despues de aplicar su politica de validacion y los firma con una clave privada protegida. Los clientes confian en un conjunto de raices y verifican una cadena de firmas desde el certificado presentado hasta una de ellas.\n\nLa confianza no implica que toda autoridad firme directamente a cada servidor: certificados intermedios reparten la operacion y permiten aislar las claves raiz. La revocacion y la caducidad limitan credenciales comprometidas.",
    sources: ["rfc5280"],
  },
  {
    slug: "dockerfile",
    name: "Dockerfile",
    kind: "abstract_concept",
    summary: "Documento declarativo con instrucciones ordenadas que Docker usa para construir reproduciblemente una imagen de contenedor.",
    body: "Un Dockerfile parte normalmente de una imagen base y aplica instrucciones como `COPY`, `RUN`, `ENV` y `CMD`. Las instrucciones que modifican el sistema de ficheros producen capas reutilizables y la configuracion restante se guarda como metadatos.\n\nEl archivo describe una construccion, no un contenedor en ejecucion. Separar ambas fases permite revisar el origen del artefacto, aprovechar cache y publicar la misma imagen para ejecutarla despues en entornos diferentes.",
    sources: ["dockerfile-docs"],
  },
  {
    slug: "image-layer",
    name: "Capa de imagen",
    kind: "abstract_concept",
    summary: "Conjunto inmutable de cambios de sistema de ficheros que se apila con otras capas para formar una imagen de contenedor.",
    body: "Cada capa registra adiciones, modificaciones o borrados respecto a la anterior y se identifica por su contenido. Varias imagenes pueden compartir las mismas capas, lo que reduce almacenamiento y transferencia.\n\nAl ejecutar la imagen, el motor presenta la union de sus capas de solo lectura y añade una capa escribible propia del contenedor. Cambiar un archivo no reescribe las capas originales, sino que aplica una operacion de copia al escribir.",
    sources: ["docker-storage"],
  },
  {
    slug: "container-registry",
    name: "Registro de contenedores",
    kind: "tool",
    summary: "Servicio que almacena y distribuye manifiestos y capas de imagen identificados mediante nombres, etiquetas y resúmenes de contenido.",
    body: "Un registro permite publicar y descargar imagenes sin transferir de nuevo las capas que ya existen. Un repositorio agrupa versiones de una imagen; una etiqueta ofrece un nombre mutable y un digest identifica de forma inmutable un manifiesto concreto.\n\nEl registro no ejecuta los contenedores. Su responsabilidad es distribuir artefactos y aplicar controles de acceso, mientras el motor local verifica, almacena y monta el contenido descargado.",
    sources: ["docker-registry", "docker-storage"],
  },
  {
    slug: "volume",
    name: "Volumen de contenedor",
    kind: "abstract_concept",
    summary: "Almacen persistente gestionado fuera de la capa escribible de un contenedor y montado en una ruta de su sistema de ficheros.",
    body: "Un volumen separa los datos con ciclo de vida propio del contenedor que los usa. El motor administra su ubicacion y puede volver a montarlo en una ejecucion nueva, por lo que eliminar un contenedor no tiene que eliminar la informacion.\n\nEsta separacion evita incorporar datos cambiantes a las capas de imagen y facilita compartirlos o respaldarlos. Los permisos, la concurrencia y la portabilidad siguen dependiendo del controlador y de la aplicacion.",
    sources: ["docker-volumes"],
  },
  {
    slug: "docker-compose",
    name: "Docker Compose",
    kind: "tool",
    summary: "Herramienta y especificacion para declarar y operar aplicaciones compuestas por varios contenedores, redes, volumenes y configuraciones.",
    body: "Compose describe servicios y sus relaciones operativas en un archivo YAML. Cada servicio selecciona una imagen o construccion y declara comandos, puertos, variables, redes, dependencias y volumenes.\n\nLa herramienta transforma ese modelo en recursos del motor de contenedores y permite levantar o retirar el conjunto como un proyecto. Coordina una aplicacion en un unico entorno, pero no reemplaza por si sola a un orquestador distribuido.",
    sources: ["compose-spec"],
  },
];

export const relations: SeedRelation[] = [
  // --- requires: dependencias duras. Debe quedar aciclico. ---
  { source: "tcp", type: "requires", target: "ip" },
  { source: "udp", type: "requires", target: "ip" },
  // Fue cierto para HTTP/1.x y HTTP/2, pero no para HTTP/3. Se conserva como
  // historia retirada y las versiones concretas expresan el transporte.
  { source: "http", type: "requires", target: "tcp", status: "deprecated" },
  { source: "tls", type: "requires", target: "tcp" },
  { source: "dns", type: "requires", target: "udp" },
  { source: "docker", type: "requires", target: "linux" },
  { source: "container", type: "requires", target: "namespace" },
  { source: "container", type: "requires", target: "cgroups" },
  { source: "process", type: "requires", target: "kernel" },
  { source: "docker", type: "requires", target: "container-image" },
  { source: "arp", type: "requires", target: "ip-address" },
  { source: "routing-table", type: "requires", target: "subnet" },
  { source: "router", type: "requires", target: "routing-table" },
  { source: "http-3", type: "requires", target: "quic" },
  { source: "quic", type: "requires", target: "udp" },
  { source: "x509-certificate", type: "requires", target: "certificate-authority" },
  { source: "docker-compose", type: "requires", target: "container" },
  { source: "source-code", type: "requires", target: "python" },
  { source: "icmp", type: "requires", target: "ip" },

  // --- uses: se apoya en, sin ser imprescindible. ---
  { source: "http", type: "uses", target: "tls" },
  { source: "http", type: "uses", target: "dns" },
  { source: "dns", type: "uses", target: "tcp" },
  { source: "docker", type: "uses", target: "namespace" },
  { source: "docker", type: "uses", target: "cgroups" },
  { source: "container", type: "uses", target: "process" },
  { source: "linux", type: "uses", target: "c" },
  { source: "python", type: "uses", target: "c" },
  { source: "tcp", type: "uses", target: "port" },
  { source: "udp", type: "uses", target: "port" },
  { source: "process", type: "uses", target: "filesystem" },
  { source: "container", type: "uses", target: "filesystem" },
  { source: "git", type: "uses", target: "filesystem" },
  // Git uso SHA-1 originalmente. La arista se conserva retirada para que la
  // historia siga siendo consultable, mientras SHA-256 expresa la alternativa vigente.
  { source: "git", type: "uses", target: "sha-1", status: "deprecated" },
  { source: "git", type: "uses", target: "sha-256" },
  { source: "git", type: "uses", target: "dag" },
  { source: "repository", type: "uses", target: "filesystem" },
  { source: "git", type: "uses", target: "repository" },
  { source: "git", type: "uses", target: "staging-area" },
  { source: "merge", type: "uses", target: "dag" },
  { source: "cpython", type: "uses", target: "c" },
  { source: "interpreter", type: "uses", target: "bytecode" },
  { source: "process", type: "uses", target: "virtual-memory" },
  { source: "process", type: "uses", target: "system-call" },
  { source: "packet", type: "uses", target: "ip-address" },
  { source: "frame", type: "uses", target: "ethernet" },
  { source: "arp", type: "uses", target: "ethernet" },
  { source: "router", type: "uses", target: "packet" },
  { source: "dhcp", type: "uses", target: "ip-address" },
  { source: "ip-address", type: "uses", target: "subnet" },
  { source: "url", type: "uses", target: "dns" },
  { source: "tls", type: "uses", target: "x509-certificate" },
  { source: "container-image", type: "uses", target: "image-layer" },
  { source: "docker", type: "uses", target: "container-registry" },
  { source: "container", type: "uses", target: "volume" },
  { source: "docker-compose", type: "uses", target: "volume" },

  // --- implements: encarnacion concreta de algo abstracto. ---
  { source: "ipv4", type: "implements", target: "ip" },
  { source: "ipv6", type: "implements", target: "ip" },
  { source: "linux", type: "implements", target: "kernel" },
  { source: "docker", type: "implements", target: "container" },
  { source: "cpython", type: "implements", target: "python" },

  // --- part_of: composicion. ---
  { source: "namespace", type: "part_of", target: "linux" },
  { source: "cgroups", type: "part_of", target: "linux" },
  { source: "commit", type: "part_of", target: "git" },
  { source: "branch", type: "part_of", target: "repository" },
  { source: "staging-area", type: "part_of", target: "repository" },
  { source: "packet", type: "part_of", target: "ip" },

  // --- compares_with: simetrico, admite ciclos por definicion. ---
  { source: "tcp", type: "compares_with", target: "udp" },
  { source: "python", type: "compares_with", target: "c" },
  { source: "compiler", type: "compares_with", target: "interpreter" },

  // --- succeeds: one-to-one, sucesion de estandares. ---
  { source: "ipv6", type: "succeeds", target: "ipv4" },
  { source: "sha-256", type: "succeeds", target: "sha-1" },

  // --- vocabulario semantico ampliado. ---
  { source: "cpython", type: "runs_on", target: "process" },
  { source: "docker", type: "runs_on", target: "linux" },
  { source: "compiler", type: "produces", target: "bytecode" },
  { source: "dockerfile", type: "produces", target: "container-image" },
  { source: "ethernet", type: "encapsulates", target: "packet" },
  { source: "ip", type: "encapsulates", target: "tcp" },
  { source: "ip", type: "encapsulates", target: "udp" },
  { source: "tls", type: "secures", target: "http" },
  { source: "quic", type: "secures", target: "http-3" },
  { source: "kernel", type: "exposes", target: "system-call" },
  { source: "tcp", type: "alternative_to", target: "udp" },
  { source: "http-3", type: "alternative_to", target: "http" },
  { source: "merge", type: "alternative_to", target: "rebase" },
];

export const learningPaths: SeedLearningPath[] = [
  {
    slug: "fundamentos-redes",
    title: "Fundamentos de redes",
    description:
      "Una ruta editorial para recorrer los conceptos minimos que sostienen la comunicacion web.",
    status: "published",
    blocks: [
      {
        title: "Encontrar el destino",
        intro:
          "Antes de hablar de fiabilidad, nombres o web hace falta una pregunta mas basica: como sabe una maquina hacia donde enviar algo. Este bloque coloca IP al principio porque ofrece el vocabulario comun para seguir el resto de la ruta. Sin esa pieza, TCP, DNS o HTTP aparecerian flotando sin un suelo compartido.",
        concepts: [{ slug: "ip", role: "primary" }],
      },
      {
        title: "Elegir como viajar",
        intro:
          "Una vez existe una forma de llegar al destino, toca decidir que clase de viaje necesita la aplicacion. No todas las conversaciones valoran lo mismo: algunas prefieren esperar para no perder nada; otras aceptan perdidas si eso mantiene el ritmo. TCP y UDP entran aqui porque convierten el mismo punto de partida, IP, en dos caminos editoriales distintos.",
        concepts: [
          {
            slug: "tcp",
            role: "primary",
            context: "Comprender que se paga por no perder nada: confirmaciones y reintentos.",
          },
          {
            slug: "udp",
            role: "primary",
            context: "Ver la eleccion contraria: menos garantias a cambio de ritmo.",
          },
          { slug: "ip", role: "support" },
        ],
      },
      {
        title: "Cambiar direcciones por nombres",
        intro:
          "Ya sabemos que las maquinas necesitan direcciones, pero las personas no navegan escribiendo numeros. Este bloque aparece antes de la web porque resuelve esa distancia entre lenguaje humano y destino tecnico. DNS merece leerse aqui como la bisagra que permite pasar de una intencion reconocible a una conexion posible.",
        concepts: [
          { slug: "dns", role: "primary" },
          { slug: "ip", role: "support" },
          { slug: "udp", role: "support" },
        ],
      },
      {
        title: "Llegar hasta la web",
        intro:
          "El ultimo bloque junta las piezas sin sustituirlas. Despues de localizar un destino, elegir transporte y resolver nombres, queda abrir la conversacion que reconocemos como web. HTTP y TLS aparecen al final porque dependen de lo anterior: uno da forma a la peticion y el otro cambia la confianza con la que esa peticion viaja.",
        concepts: [
          { slug: "http", role: "primary" },
          { slug: "tls", role: "support" },
          { slug: "tcp", role: "support" },
        ],
      },
    ],
  },
  {
    slug: "de-url-a-respuesta",
    title: "De una URL a una respuesta web",
    description:
      "El recorrido de una peticion web desde el nombre que escribe una persona hasta una respuesta HTTP protegida.",
    status: "published",
    blocks: [
      {
        title: "Encontrar la maquina",
        intro:
          "La navegacion empieza con un nombre, pero la red necesita una direccion. Este bloque une DNS e IP para separar dos responsabilidades que suelen confundirse: localizar el destino y poder encaminar paquetes hasta el. Entender esa frontera evita atribuir al navegador o a HTTP un trabajo que ocurre antes de cualquier peticion web.",
        concepts: [
          { slug: "dns", role: "primary" },
          { slug: "ip", role: "primary" },
        ],
      },
      {
        title: "Llegar al servicio correcto",
        intro:
          "Encontrar una maquina no basta, porque puede ejecutar muchos servicios al mismo tiempo. Los puertos aparecen aqui como el dato que completa el destino, mientras TCP aporta una conversacion fiable y ordenada. Juntos explican por que una misma direccion puede atender web, correo y otras aplicaciones sin mezclar sus flujos.",
        concepts: [
          { slug: "port", role: "primary" },
          { slug: "tcp", role: "primary" },
          { slug: "ip", role: "support" },
        ],
      },
      {
        title: "Proteger la conversacion",
        intro:
          "Con el transporte abierto todavia falta decidir si podemos confiar en el otro extremo y si alguien puede leer o modificar el trafico. TLS ocupa este bloque porque transforma una conexion funcional en una conexion autenticada y cifrada. Esa proteccion debe entenderse antes de interpretar los mensajes de la aplicacion.",
        concepts: [
          { slug: "tls", role: "primary" },
          { slug: "tcp", role: "support" },
        ],
      },
      {
        title: "Hablar HTTP",
        intro:
          "Solo despues de resolver, conectar y proteger aparece la semantica que reconoce la web. HTTP cierra el recorrido porque define recursos, metodos, cabeceras y respuestas, pero delega en todas las capas anteriores la entrega y la seguridad. Leerlo al final permite distinguir claramente que garantiza cada pieza de la comunicacion.",
        concepts: [
          { slug: "http", role: "primary" },
          { slug: "tls", role: "support" },
          { slug: "dns", role: "support" },
        ],
      },
    ],
  },
  {
    slug: "como-funciona-un-contenedor",
    title: "Como funciona un contenedor",
    description:
      "Desde un proceso normal de Linux hasta el aislamiento, los limites de recursos y el empaquetado que ofrece Docker.",
    status: "published",
    blocks: [
      {
        title: "Empezar por procesos y kernel",
        intro:
          "Un contenedor no es una maquina pequena, sino un conjunto de procesos sometidos a reglas del kernel. Por eso la ruta comienza aqui: proceso explica que se ejecuta y kernel quien controla memoria, CPU y hardware. Sin esta base, el aislamiento posterior parece virtualizacion cuando en realidad reutiliza mecanismos del sistema operativo.",
        concepts: [
          { slug: "process", role: "primary" },
          { slug: "kernel", role: "primary" },
          { slug: "linux", role: "support" },
        ],
      },
      {
        title: "Separar vistas y limitar recursos",
        intro:
          "Una vez entendido el proceso, toca ver como el kernel puede mostrarle un mundo distinto y ponerle fronteras cuantitativas. Los namespaces controlan lo que el proceso ve; los cgroups, cuanto puede consumir. Se estudian juntos porque el aislamiento util necesita ambas dimensiones y ninguna de ellas crea por si sola un contenedor completo.",
        concepts: [
          { slug: "namespace", role: "primary" },
          { slug: "cgroups", role: "primary" },
          { slug: "linux", role: "support" },
        ],
      },
      {
        title: "Preparar el entorno de ficheros",
        intro:
          "Aislar procesos y recursos no les proporciona automaticamente los programas y bibliotecas que necesitan. Este bloque introduce el sistema de ficheros como la vista operativa del entorno y la imagen como su forma empaquetada e inmutable. La distincion permite entender que se distribuye antes de ejecutar y que cambia durante la ejecucion.",
        concepts: [
          { slug: "filesystem", role: "primary" },
          { slug: "container-image", role: "primary" },
          { slug: "namespace", role: "support" },
        ],
      },
      {
        title: "Componerlo con Docker",
        intro:
          "El ultimo bloque ya puede nombrar el resultado sin magia. Un contenedor combina procesos, aislamiento, limites y una vista de ficheros; Docker coordina su construccion, distribucion y arranque mediante imagenes. Llegar aqui despues de las piezas internas deja claro que Docker es una plataforma de trabajo sobre Linux, no el mecanismo fundamental de aislamiento.",
        concepts: [
          { slug: "container", role: "primary" },
          { slug: "docker", role: "primary" },
          { slug: "container-image", role: "support" },
        ],
      },
    ],
  },
  {
    slug: "como-funciona-git",
    title: "Como funciona Git",
    description: "Del repositorio y el indice al DAG de commits, las ramas y las dos formas principales de integrar historia.",
    status: "published",
    blocks: [
      {
        title: "Guardar un proyecto como objetos",
        intro: "Antes de aprender ramas conviene separar los archivos visibles del almacen que conserva la historia. Este bloque presenta el repositorio como una base de objetos sobre el sistema de ficheros y situa a Git como la herramienta que crea, encuentra y comparte ese contenido sin depender de un servidor central.",
        concepts: [
          { slug: "repository", role: "primary" },
          { slug: "git", role: "primary" },
          { slug: "filesystem", role: "support" },
        ],
      },
      {
        title: "Preparar una instantanea",
        intro: "El siguiente paso distingue lo que existe en el directorio de trabajo de lo que entrara en la historia. El area de preparacion permite elegir el arbol exacto y el commit lo convierte en una instantanea inmutable enlazada con sus padres. Esta frontera explica muchos resultados que de otro modo parecen caprichos de comandos.",
        concepts: [
          { slug: "staging-area", role: "primary" },
          { slug: "commit", role: "primary" },
          { slug: "repository", role: "support" },
        ],
      },
      {
        title: "Mover nombres sobre un grafo",
        intro: "Una vez existen commits enlazados, una rama deja de parecer una copia completa del proyecto. El DAG aporta la forma de la historia y la rama solo nombra una de sus puntas moviles. Estudiarlos juntos prepara la lectura de divergencias sin introducir todavia ninguna estrategia para resolverlas.",
        concepts: [
          { slug: "dag", role: "primary" },
          { slug: "branch", role: "primary" },
          { slug: "commit", role: "support" },
        ],
      },
      {
        title: "Integrar o reconstruir historia",
        intro: "Cuando dos ramas divergen hay dos decisiones distintas: conservar la topologia y reunirla, o reconstruir cambios sobre otra base. Merge y rebase aparecen al final porque sus efectos solo se entienden al saber que los padres forman parte del commit y que una rama es una referencia, no una carpeta duplicada.",
        concepts: [
          { slug: "merge", role: "primary" },
          { slug: "rebase", role: "primary" },
          { slug: "dag", role: "support" },
        ],
      },
    ],
  },
  {
    slug: "de-python-a-proceso",
    title: "De Python a un proceso",
    description: "El recorrido desde el codigo fuente hasta el bytecode ejecutado por CPython dentro de los limites del sistema operativo.",
    status: "published",
    blocks: [
      {
        title: "Separar lenguaje y programa",
        intro: "Python define reglas para expresar programas, mientras un archivo concreto contiene codigo fuente escrito con ellas. Empezar por esta separacion evita atribuir al lenguaje decisiones que pertenecen a una implementacion. El objetivo del bloque es preparar la pregunta por quien transforma el texto y donde ocurre finalmente su ejecucion.",
        concepts: [
          { slug: "python", role: "primary" },
          { slug: "source-code", role: "primary" },
        ],
      },
      {
        title: "Traducir antes de ejecutar",
        intro: "Las etiquetas compilado e interpretado suelen presentarse como opuestas, pero un entorno real puede combinar ambas tareas. Este bloque abre el compilador, el bytecode y el interprete en ese orden para mostrar una cadena de representaciones, sin confundir el resultado intermedio con instrucciones nativas de una CPU concreta.",
        concepts: [
          { slug: "compiler", role: "primary" },
          { slug: "bytecode", role: "primary" },
          { slug: "interpreter", role: "primary" },
        ],
      },
      {
        title: "Concretarlo en CPython",
        intro: "Con las funciones anteriores separadas ya se puede estudiar la implementacion de referencia sin convertir sus detalles en definiciones universales de Python. CPython conecta el lenguaje con C, compila a su bytecode y mantiene el bucle que lo evalua. Este punto une por primera vez la especificacion con un programa ejecutable concreto.",
        concepts: [
          { slug: "cpython", role: "primary" },
          { slug: "c", role: "support" },
          { slug: "bytecode", role: "support" },
        ],
      },
      {
        title: "Cruzar la frontera del kernel",
        intro: "El interprete no controla directamente memoria, discos ni red. Como cualquier otro programa vive dentro de un proceso, recibe un espacio de memoria virtual y solicita operaciones privilegiadas mediante llamadas al sistema. Cerrar aqui el recorrido permite distinguir con precision lo que ejecuta CPython de lo que garantiza el sistema operativo.",
        concepts: [
          { slug: "process", role: "primary" },
          { slug: "virtual-memory", role: "primary" },
          { slug: "system-call", role: "primary" },
          { slug: "kernel", role: "support" },
        ],
      },
    ],
  },
  {
    slug: "viaje-de-un-paquete",
    title: "El viaje de un paquete",
    description: "Como una maquina configura su red, decide el siguiente salto y transporta un paquete IP dentro de tramas locales.",
    status: "published",
    blocks: [
      {
        title: "Obtener una identidad local",
        intro: "Antes de enviar nada, una interfaz necesita una direccion y datos que describan su entorno inmediato. DHCP automatiza esa llegada y entrega valores que despues usaran otros mecanismos. La direccion IP y la subred se estudian aqui como configuracion, dejando para los bloques siguientes la decision de encaminamiento y la entrega fisica.",
        concepts: [
          { slug: "dhcp", role: "primary" },
          { slug: "ip-address", role: "primary" },
          { slug: "subnet", role: "primary" },
        ],
      },
      {
        title: "Elegir el siguiente salto",
        intro: "Con una direccion configurada, el destino se compara con prefijos y no con una lista de maquinas conocidas. La tabla de rutas expresa esa decision y el router aparece cuando el paquete debe abandonar el enlace actual. Este bloque separa elegir el camino de transmitir efectivamente los bits por el medio local.",
        concepts: [
          { slug: "routing-table", role: "primary" },
          { slug: "router", role: "primary" },
          { slug: "subnet", role: "support" },
        ],
      },
      {
        title: "Encapsular para el enlace",
        intro: "La decision IP todavia no produce una transmision Ethernet. ARP resuelve la direccion local del siguiente salto y una trama envuelve el paquete para cruzar ese unico enlace. Abrir estas piezas juntas deja clara la diferencia entre una direccion que sirve durante el recorrido y otra que se reemplaza en cada salto.",
        concepts: [
          { slug: "arp", role: "primary" },
          { slug: "frame", role: "primary" },
          { slug: "ethernet", role: "primary" },
          { slug: "packet", role: "support" },
        ],
      },
      {
        title: "Reenviar y observar fallos",
        intro: "Cada router desencapsula, consulta y vuelve a encapsular el mismo paquete para el enlace siguiente. ICMP completa el recorrido porque permite comunicar que algo no pudo continuar o que se agoto el limite de saltos. No garantiza la entrega, pero hace observable una parte esencial del comportamiento de mejor esfuerzo de IP.",
        concepts: [
          { slug: "packet", role: "primary" },
          { slug: "router", role: "primary" },
          { slug: "icmp", role: "primary" },
          { slug: "ip", role: "support" },
        ],
      },
    ],
  },
  {
    slug: "web-moderna-y-confianza",
    title: "Web moderna y confianza",
    description: "De la URL y los certificados a TLS, QUIC y HTTP/3, separando identidad, seguridad, transporte y semantica.",
    status: "published",
    blocks: [
      {
        title: "Interpretar el destino",
        intro: "La navegacion empieza antes de DNS y del transporte: el navegador debe interpretar una URL para separar esquema, autoridad, puerto y recurso. Ese resultado determina que nombre resolver y que protocolo intentar. Estudiar la URL primero evita tratarla como una direccion IP decorada o como si ya fuera una peticion HTTP.",
        concepts: [
          { slug: "url", role: "primary" },
          { slug: "dns", role: "support" },
          { slug: "port", role: "support" },
        ],
      },
      {
        title: "Construir confianza",
        intro: "Cifrar una conversacion no basta si no sabemos con quien hablamos. La autoridad certificadora y el certificado X.509 forman la cadena que vincula un nombre con una clave publica. Este bloque los coloca antes de TLS porque son los datos de identidad que el protocolo comprobara durante su establecimiento seguro.",
        concepts: [
          { slug: "certificate-authority", role: "primary" },
          { slug: "x509-certificate", role: "primary" },
        ],
      },
      {
        title: "Proteger la aplicacion",
        intro: "Con la identidad preparada, TLS puede autenticar al servidor, acordar claves y proteger los mensajes posteriores. HTTP se mantiene separado porque define recursos y respuestas, mientras TLS aporta confidencialidad e integridad. Esta frontera permite entender HTTPS como composicion de responsabilidades y no como un protocolo completamente distinto de HTTP.",
        concepts: [
          { slug: "tls", role: "primary" },
          { slug: "http", role: "primary" },
          { slug: "x509-certificate", role: "support" },
        ],
      },
      {
        title: "Cambiar el transporte con HTTP tres",
        intro: "La ultima etapa rompe una simplificacion frecuente: HTTP no depende siempre de TCP. QUIC reconstruye sobre UDP un transporte seguro con flujos independientes y HTTP tres adapta a ellos la misma semantica web. Leerlos al final permite comparar arquitecturas sin confundir una version de transporte con un cambio de significado de los mensajes.",
        concepts: [
          { slug: "quic", role: "primary" },
          { slug: "http-3", role: "primary" },
          { slug: "udp", role: "support" },
          { slug: "http", role: "support" },
        ],
      },
    ],
  },
  {
    slug: "de-dockerfile-a-aplicacion",
    title: "De Dockerfile a aplicacion",
    description: "Como se construye, distribuye y ejecuta una aplicacion de contenedores con imagenes, registros, volumenes y Compose.",
    status: "published",
    blocks: [
      {
        title: "Describir la construccion",
        intro: "Una imagen no deberia aparecer como un archivo opaco creado por comandos manuales. El Dockerfile declara los pasos y Docker los transforma en un artefacto reproducible. Abrir ambos conceptos aqui conecta la intencion de construccion con la plataforma que la ejecuta, antes de entrar en los detalles de almacenamiento y distribucion.",
        concepts: [
          { slug: "dockerfile", role: "primary" },
          { slug: "docker", role: "primary" },
          { slug: "container-image", role: "support" },
        ],
      },
      {
        title: "Formar una imagen por capas",
        intro: "Cada paso relevante de la construccion deja cambios reutilizables y la imagen ordena esas piezas inmutables. La capa merece estudiarse junto al sistema de ficheros porque registra diferencias sobre el arbol, no una maquina completa. Esta base explica despues tanto la cache de construccion como las descargas parciales.",
        concepts: [
          { slug: "image-layer", role: "primary" },
          { slug: "container-image", role: "primary" },
          { slug: "filesystem", role: "support" },
        ],
      },
      {
        title: "Distribuir y conservar datos",
        intro: "El artefacto y los datos de ejecucion tienen ciclos de vida distintos. El registro distribuye imagenes inmutables y el volumen conserva informacion que debe sobrevivir a un contenedor concreto. Estudiarlos juntos evita dos errores comunes: usar el registro como runtime y guardar datos persistentes dentro de la capa escribible efimera.",
        concepts: [
          { slug: "container-registry", role: "primary" },
          { slug: "volume", role: "primary" },
          { slug: "container-image", role: "support" },
        ],
      },
      {
        title: "Componer varios servicios",
        intro: "Con imagenes distribuibles y almacenamiento separado ya se puede declarar una aplicacion completa. Docker Compose coordina servicios, redes y volumenes como un proyecto y crea los contenedores necesarios. Aparece al final porque organiza piezas anteriores; no redefine el aislamiento del kernel ni sustituye la construccion de cada imagen.",
        concepts: [
          { slug: "docker-compose", role: "primary" },
          { slug: "container", role: "primary" },
          { slug: "volume", role: "support" },
          { slug: "docker", role: "support" },
        ],
      },
    ],
  },
];
