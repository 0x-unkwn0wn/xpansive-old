import type { SeedLearningPath } from "./csDomain.js";

export const domainCode = "sec";
export const domainName = "Ciberseguridad";

/**
 * SEC no posee conceptos: sus rutas reutilizan el catalogo global. Esto evita
 * volver a crear TCP, TLS o namespaces con una segunda identidad.
 */
export const learningPaths: SeedLearningPath[] = [
  {
    slug: "analisis-de-trafico",
    title: "Analisis de trafico de red",
    description:
      "De la captura de tramas a la interpretacion de rutas, protocolos de transporte y mensajes de control.",
    status: "published",
    blocks: [
      {
        title: "Distinguir enlace y red",
        intro:
          "Una captura mezcla informacion de varias capas y resulta facil tratarla como un unico mensaje. Empezar por Ethernet, la trama y el paquete permite separar la entrega dentro del enlace del recorrido IP entre redes. Esa frontera sera la referencia para interpretar despues direcciones, protocolos y cambios entre saltos.",
        concepts: [
          { slug: "ethernet", role: "primary" },
          { slug: "frame", role: "primary" },
          { slug: "packet", role: "primary" },
          { slug: "ip", role: "support" },
        ],
      },
      {
        title: "Reconstruir el siguiente salto",
        intro:
          "Una direccion observada no explica por si sola por donde intentara salir el trafico. La subred y la tabla de rutas permiten reconstruir la decision, mientras ARP muestra como se convierte el siguiente salto IP en un destino local de Ethernet. Juntas revelan configuraciones erroneas y suplantaciones dentro del enlace.",
        concepts: [
          { slug: "subnet", role: "primary" },
          { slug: "routing-table", role: "primary" },
          { slug: "arp", role: "primary" },
          { slug: "ip-address", role: "support" },
        ],
      },
      {
        title: "Interpretar conversaciones",
        intro:
          "Tras localizar los extremos toca reconocer la clase de intercambio. TCP conserva estado y orden, UDP mantiene datagramas independientes y los puertos permiten asociar ambos con servicios. Estudiarlos juntos prepara la lectura de flujos, retransmisiones y patrones anormales sin atribuir al transporte el significado propio de cada aplicacion.",
        concepts: [
          { slug: "tcp", role: "primary" },
          { slug: "udp", role: "primary" },
          { slug: "port", role: "primary" },
          { slug: "ip", role: "support" },
        ],
      },
      {
        title: "Usar las senales de control",
        intro:
          "No todo paquete pertenece a una sesion de aplicacion. ICMP comunica errores y condiciones del recorrido, y un router puede generarlo cuando no consigue continuar. Cerrar con estas senales permite distinguir diagnostico legitimo, fallos de encaminamiento y actividad de reconocimiento sin asumir que toda ausencia de respuesta significa el mismo problema.",
        concepts: [
          { slug: "icmp", role: "primary" },
          { slug: "router", role: "primary" },
          { slug: "packet", role: "support" },
        ],
      },
    ],
  },
  {
    slug: "seguridad-web",
    title: "Seguridad de una conexion web",
    description:
      "Como se localiza, autentica y protege un servicio web, desde la URL hasta TLS y HTTP/3.",
    status: "published",
    blocks: [
      {
        title: "Del nombre al servicio",
        intro:
          "Antes de evaluar cifrado hay que saber que destino solicito realmente el cliente. La URL separa esquema, autoridad y recurso; DNS resuelve el nombre y el puerto identifica el servicio dentro de la maquina. Esta secuencia proporciona el contexto necesario para reconocer redirecciones, resoluciones manipuladas y conexiones al extremo equivocado.",
        concepts: [
          { slug: "url", role: "primary" },
          { slug: "dns", role: "primary" },
          { slug: "port", role: "support" },
        ],
      },
      {
        title: "Validar la identidad",
        intro:
          "Una clave permite cifrar, pero no demuestra por si sola a quien pertenece. Los certificados X.509 vinculan nombres y claves publicas, y las autoridades certificadoras permiten verificar esa afirmacion mediante cadenas de firmas. Este bloque prepara la autenticacion antes de estudiar como TLS usa el resultado para proteger una sesion.",
        concepts: [
          { slug: "x509-certificate", role: "primary" },
          { slug: "certificate-authority", role: "primary" },
        ],
      },
      {
        title: "Proteger los mensajes HTTP",
        intro:
          "TLS y HTTP resuelven problemas distintos que una URL HTTPS compone. TLS autentica, acuerda claves y protege bytes; HTTP define recursos, metodos y respuestas. Mantenerlos separados ayuda a localizar configuraciones debiles, certificados invalidos y errores de aplicacion sin convertir cualquier incidente web en un fallo generico de cifrado.",
        concepts: [
          { slug: "tls", role: "primary" },
          { slug: "http", role: "primary" },
          { slug: "x509-certificate", role: "support" },
        ],
      },
      {
        title: "Reconocer el transporte moderno",
        intro:
          "Una inspeccion que solo busca conexiones TCP deja fuera una parte creciente de la web. QUIC construye transporte seguro sobre UDP y HTTP tres lleva por sus flujos la semantica HTTP. Estudiarlos al final permite reconocer la arquitectura sin confundir trafico UDP con ausencia de conexion, fiabilidad o autenticacion.",
        concepts: [
          { slug: "quic", role: "primary" },
          { slug: "http-3", role: "primary" },
          { slug: "udp", role: "support" },
          { slug: "tls", role: "support" },
        ],
      },
    ],
  },
  {
    slug: "confianza-criptografica",
    title: "Confianza criptografica en la web",
    description:
      "Hashes, certificados y protocolos: que garantiza cada pieza y donde terminan sus responsabilidades.",
    status: "published",
    blocks: [
      {
        title: "Identificar contenido con hashes",
        intro:
          "Una funcion hash resume contenido sin necesitar una clave, pero sus garantias dependen del algoritmo y del adversario. SHA uno muestra como una opcion antes aceptada puede perder resistencia a colisiones, mientras SHA doscientos cincuenta y seis representa la alternativa vigente del catalogo. La comparacion prepara una lectura critica de identificadores y firmas.",
        concepts: [
          { slug: "sha-1", role: "primary" },
          { slug: "sha-256", role: "primary" },
        ],
      },
      {
        title: "Vincular identidad y clave",
        intro:
          "Un resumen detecta cambios, pero no atribuye por si mismo una clave a una organizacion o nombre. El certificado contiene esa afirmacion y la autoridad certificadora la firma dentro de una politica de confianza. Este bloque separa la identidad verificable del cifrado que se establecera mas adelante durante la conexion.",
        concepts: [
          { slug: "x509-certificate", role: "primary" },
          { slug: "certificate-authority", role: "primary" },
          { slug: "sha-256", role: "support" },
        ],
      },
      {
        title: "Aplicar la confianza a una sesion",
        intro:
          "TLS consume certificados y primitivas criptograficas para autenticar un extremo y negociar claves efimeras. Llegar aqui despues de identidad e integridad evita describirlo simplemente como cifrado. El protocolo protege una conversacion concreta, pero no garantiza que la aplicacion sea segura ni que el contenido recibido sea verdadero.",
        concepts: [
          { slug: "tls", role: "primary" },
          { slug: "x509-certificate", role: "support" },
          { slug: "certificate-authority", role: "support" },
        ],
      },
      {
        title: "Trasladarlo a transportes nuevos",
        intro:
          "QUIC integra el establecimiento TLS en su propio transporte y demuestra que las mismas piezas pueden componerse de otra manera. Compararlo con el uso tradicional de TLS sobre TCP aclara que seguridad, fiabilidad y semantica de aplicacion son capas relacionadas pero independientes, cada una con fallos y evidencias diferentes.",
        concepts: [
          { slug: "quic", role: "primary" },
          { slug: "tls", role: "primary" },
          { slug: "tcp", role: "support" },
          { slug: "udp", role: "support" },
        ],
      },
    ],
  },
  {
    slug: "aislamiento-de-contenedores",
    title: "Seguridad y aislamiento de contenedores",
    description:
      "Que frontera ofrece un contenedor Linux y que riesgos permanecen al compartir el kernel y los recursos del anfitrion.",
    status: "published",
    blocks: [
      {
        title: "Partir de la frontera real",
        intro:
          "Un contenedor no introduce un kernel propio, de modo que su seguridad empieza en la separacion entre proceso y nucleo. Revisar primero esa frontera evita atribuir a Docker propiedades de una maquina virtual. Las llamadas al sistema muestran ademas la superficie mediante la que el codigo aislado sigue solicitando operaciones privilegiadas.",
        concepts: [
          { slug: "process", role: "primary" },
          { slug: "kernel", role: "primary" },
          { slug: "system-call", role: "support" },
        ],
      },
      {
        title: "Limitar vistas y consumo",
        intro:
          "Los namespaces recortan lo que un grupo de procesos puede observar y los cgroups controlan cuanto puede consumir. Ninguno sustituye al otro, y ambos dependen del mismo kernel Linux. Este bloque permite evaluar el aislamiento como una composicion de mecanismos concretos en lugar de una propiedad binaria llamada estar dentro.",
        concepts: [
          { slug: "namespace", role: "primary" },
          { slug: "cgroups", role: "primary" },
          { slug: "linux", role: "support" },
        ],
      },
      {
        title: "Separar artefacto y datos",
        intro:
          "La imagen define una base inmutable y el volumen introduce datos con otro ciclo de vida. Desde seguridad, la distincion importa porque una imagen puede inspeccionarse y fijarse por contenido, mientras un volumen cambia durante la ejecucion y puede exponer informacion persistente a procesos nuevos si se monta sin cuidado.",
        concepts: [
          { slug: "container-image", role: "primary" },
          { slug: "image-layer", role: "primary" },
          { slug: "volume", role: "primary" },
          { slug: "filesystem", role: "support" },
        ],
      },
      {
        title: "Evaluar la plataforma completa",
        intro:
          "Docker y Compose coordinan construccion, configuracion y ejecucion, pero conservan la frontera de aislamiento proporcionada por Linux. Cerrar con la plataforma permite revisar imagenes, montajes y servicios como decisiones operativas sin olvidar el riesgo estructural de compartir kernel y la necesidad de reducir privilegios y superficie expuesta.",
        concepts: [
          { slug: "container", role: "primary" },
          { slug: "docker", role: "primary" },
          { slug: "docker-compose", role: "primary" },
          { slug: "linux", role: "support" },
        ],
      },
    ],
  },
];
