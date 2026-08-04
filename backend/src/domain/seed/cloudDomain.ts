import type { SeedConcept, SeedLearningPath, SeedRelation, SeedSource } from "./csDomain.js";

export const domainCode = "cloud";
export const domainName = "Cloud e infraestructura";
export const domainDescription = "Cómputo, disponibilidad y automatización de infraestructura distribuida.";

export const sources: SeedSource[] = [
  { key: "nist-cloud", title: "NIST SP 800-145: The NIST Definition of Cloud Computing", url: "https://csrc.nist.gov/publications/detail/sp/800-145/final", sourceType: "official_doc" },
  { key: "aws-regions", title: "AWS: Regions and Availability Zones", url: "https://docs.aws.amazon.com/global-infrastructure/latest/regions/aws-regions-availability-zones.html", sourceType: "official_doc" },
  { key: "aws-elb", title: "Elastic Load Balancing User Guide", url: "https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/what-is-load-balancing.html", sourceType: "official_doc" },
  { key: "aws-autoscaling", title: "Amazon EC2 Auto Scaling User Guide", url: "https://docs.aws.amazon.com/autoscaling/ec2/userguide/what-is-amazon-ec2-auto-scaling.html", sourceType: "official_doc" },
  { key: "s3-model", title: "Amazon S3: How S3 works", url: "https://docs.aws.amazon.com/AmazonS3/latest/userguide/Welcome.html", sourceType: "official_doc" },
  { key: "terraform", title: "Terraform Documentation: What is Infrastructure as Code?", url: "https://developer.hashicorp.com/terraform/tutorials/aws-get-started/infrastructure-as-code", sourceType: "official_doc" },
];

export const concepts: SeedConcept[] = [
  { slug: "cloud-computing", name: "Computación en la nube", kind: "abstract_concept", aliases: ["Cloud computing"], summary: "Modelo de acceso bajo demanda a recursos configurables que pueden aprovisionarse rápidamente.", body: "La computación en la nube ofrece recursos compartidos mediante interfaces de autoservicio, elasticidad y medición de uso. Describe un modelo operativo, no una ubicación física ni un producto concreto. Los servicios abstraen partes distintas de la infraestructura y reparten responsabilidades entre proveedor y consumidor.", sources: ["nist-cloud"] },
  { slug: "virtual-machine", name: "Máquina virtual", kind: "abstract_concept", aliases: ["VM"], summary: "Entorno de cómputo aislado que presenta hardware virtual a un sistema operativo invitado.", body: "Una máquina virtual ejecuta un sistema operativo sobre recursos virtualizados de CPU, memoria, red y almacenamiento. Proporciona una frontera diferente a la del contenedor porque incluye un kernel invitado. Su ciclo de vida puede automatizarse como cualquier otro recurso de infraestructura.", sources: ["nist-cloud"] },
  { slug: "hypervisor", name: "Hipervisor", kind: "abstract_concept", summary: "Capa que crea y administra máquinas virtuales sobre recursos físicos.", body: "El hipervisor reparte hardware entre máquinas virtuales y controla su ejecución aislada. Puede ejecutarse directamente sobre el equipo o sobre un sistema anfitrión. La virtualización permite consolidar cargas, pero no elimina límites físicos ni la necesidad de gestionar capacidad.", sources: ["nist-cloud"] },
  { slug: "cloud-region", name: "Región cloud", kind: "abstract_concept", aliases: ["Región"], summary: "Área geográfica independiente en la que un proveedor agrupa infraestructura cloud.", body: "Una región contiene varias ubicaciones de infraestructura separadas y permite decidir proximidad, residencia de datos y alcance de fallos. Replicar entre regiones aumenta la tolerancia a desastres, pero añade latencia, coste y problemas de consistencia que la aplicación debe asumir.", sources: ["aws-regions"] },
  { slug: "availability-zone", name: "Zona de disponibilidad", kind: "abstract_concept", aliases: ["AZ"], summary: "Conjunto aislado de centros de datos dentro de una región cloud.", body: "Una zona de disponibilidad busca limitar fallos correlacionados de energía, red o edificio sin alejarse demasiado de otras zonas de la región. Distribuir réplicas entre zonas mejora disponibilidad solo si las dependencias y el tráfico también evitan un punto único de fallo.", sources: ["aws-regions"] },
  { slug: "load-balancer", name: "Balanceador de carga", kind: "abstract_concept", summary: "Componente que distribuye solicitudes entre varios destinos disponibles.", body: "Un balanceador recibe tráfico, selecciona un destino según una política y excluye instancias que no superan comprobaciones de salud. Puede operar en distintas capas y terminar TLS. Distribuir solicitudes no hace que el estado de aplicación sea replicable ni corrige dependencias compartidas.", sources: ["aws-elb"] },
  { slug: "autoscaling", name: "Autoescalado", kind: "abstract_concept", summary: "Ajuste automático de capacidad según demanda, calendario o estado observado.", body: "El autoescalado incrementa o reduce réplicas para mantener objetivos de capacidad. Necesita señales representativas, límites y tiempos de estabilización; reaccionar demasiado rápido puede amplificar oscilaciones. Una carga debe tolerar instancias que aparecen y desaparecen.", sources: ["aws-autoscaling"] },
  { slug: "object-storage", name: "Almacenamiento de objetos", kind: "abstract_concept", summary: "Servicio que almacena objetos identificados por claves dentro de contenedores lógicos.", body: "El almacenamiento de objetos gestiona datos como objetos completos con clave y metadatos, accedidos mediante una API. No ofrece las mismas operaciones que un sistema de ficheros ni una base relacional. Favorece durabilidad y escala para contenido, copias y artefactos.", sources: ["s3-model"] },
  { slug: "infrastructure-as-code", name: "Infraestructura como código", kind: "abstract_concept", aliases: ["IaC"], summary: "Gestión de infraestructura mediante definiciones versionadas y procesos automatizados.", body: "La infraestructura como código convierte recursos y configuración en definiciones revisables, repetibles y auditables. Un motor compara la intención con el estado remoto y aplica cambios. El código no elimina el estado ni los riesgos de una modificación destructiva, por lo que el plan debe revisarse.", sources: ["terraform"] },
  { slug: "terraform", name: "Terraform", kind: "tool", summary: "Herramienta declarativa para gestionar infraestructura mediante proveedores y estado.", body: "Terraform interpreta configuración declarativa, consulta el estado conocido y genera un plan para acercar recursos reales a la intención. Los proveedores traducen recursos a APIs externas. El archivo de estado contiene identidades y puede incluir datos sensibles, por lo que requiere protección y coordinación.", sources: ["terraform"] },
];

export const relations: SeedRelation[] = [
  { source: "cloud-computing", type: "uses", target: "virtual-machine" },
  { source: "virtual-machine", type: "runs_on", target: "hypervisor" },
  { source: "availability-zone", type: "part_of", target: "cloud-region" },
  { source: "load-balancer", type: "uses", target: "tcp" },
  { source: "load-balancer", type: "uses", target: "http" },
  { source: "autoscaling", type: "uses", target: "metric" },
  { source: "kubernetes-service", type: "uses", target: "load-balancer" },
  { source: "infrastructure-as-code", type: "uses", target: "git" },
  { source: "terraform", type: "implements", target: "infrastructure-as-code" },
  { source: "deployment-pipeline", type: "uses", target: "terraform" },
];

export const learningPaths: SeedLearningPath[] = [
  { slug: "fundamentos-de-infraestructura-cloud", title: "Fundamentos de infraestructura cloud", description: "De la virtualización a una aplicación distribuida entre zonas y servida con una dirección estable.", status: "published", blocks: [
    { title: "Entender el modelo cloud", intro: "La nube combina autoservicio, recursos compartidos y elasticidad. La máquina virtual permite ver una de las unidades de cómputo que ese modelo expone.", concepts: [{ slug: "cloud-computing", role: "primary" }, { slug: "virtual-machine", role: "primary" }] },
    { title: "Separar invitados del hardware", intro: "El hipervisor presenta recursos virtuales y mantiene kernels invitados separados, una frontera distinta de la que ofrecen los contenedores.", concepts: [{ slug: "hypervisor", role: "primary" }, { slug: "virtual-machine", role: "primary" }, { slug: "container", role: "support" }] },
    { title: "Diseñar el alcance de los fallos", intro: "Regiones y zonas expresan fronteras operativas. Distribuir réplicas exige elegir qué fallos se pretende soportar y qué latencia se acepta.", concepts: [{ slug: "cloud-region", role: "primary" }, { slug: "availability-zone", role: "primary" }] },
    { title: "Distribuir tráfico", intro: "Con varias instancias, un balanceador ofrece un destino estable y evita extremos no saludables, mientras DNS permite localizarlo por nombre.", concepts: [{ slug: "load-balancer", role: "primary" }, { slug: "dns", role: "support" }, { slug: "http", role: "support" }] },
  ] },
  { slug: "infraestructura-elastica-y-repetible", title: "Infraestructura elástica y repetible", description: "Cómo medir demanda, escalar capacidad y gestionar recursos cloud desde código versionado.", status: "published", blocks: [
    { title: "Observar antes de escalar", intro: "El autoescalado necesita una señal relacionada con saturación o demanda. Las métricas proporcionan esa serie temporal, con límites que deben elegirse con cuidado.", concepts: [{ slug: "metric", role: "primary" }, { slug: "autoscaling", role: "primary" }, { slug: "observability", role: "support" }] },
    { title: "Aceptar instancias efímeras", intro: "Escalar implica crear y retirar capacidad. El balanceador desacopla a clientes de cada instancia y el almacenamiento de objetos conserva datos fuera de ese ciclo de vida.", concepts: [{ slug: "load-balancer", role: "primary" }, { slug: "object-storage", role: "primary" }, { slug: "autoscaling", role: "support" }] },
    { title: "Declarar la infraestructura", intro: "IaC lleva redes, cómputo y políticas a definiciones revisables, de modo que recrear un entorno sea un proceso y no una colección de pasos manuales.", concepts: [{ slug: "infrastructure-as-code", role: "primary" }, { slug: "git", role: "support" }] },
    { title: "Planificar y aplicar cambios", intro: "Terraform compara configuración y estado remoto para producir un plan. Integrarlo en un pipeline permite revisar el cambio antes de modificar recursos reales.", concepts: [{ slug: "terraform", role: "primary" }, { slug: "deployment-pipeline", role: "primary" }, { slug: "infrastructure-as-code", role: "support" }] },
  ] },
];
