import type { SeedConcept, SeedLearningPath, SeedRelation, SeedSource } from "./csDomain.js";

export const domainCode = "devops";
export const domainName = "DevOps";
export const domainDescription =
  "Entrega, despliegue y operación fiable de software mediante automatización y observabilidad.";

export const sources: SeedSource[] = [
  { key: "cicd-gitlab", title: "GitLab Docs: CI/CD concepts", url: "https://docs.gitlab.com/ci/", sourceType: "official_doc" },
  { key: "k8s-overview", title: "Kubernetes Documentation: Overview", url: "https://kubernetes.io/docs/concepts/overview/", sourceType: "official_doc" },
  { key: "k8s-pods", title: "Kubernetes Documentation: Pods", url: "https://kubernetes.io/docs/concepts/workloads/pods/", sourceType: "official_doc" },
  { key: "k8s-services", title: "Kubernetes Documentation: Service", url: "https://kubernetes.io/docs/concepts/services-networking/service/", sourceType: "official_doc" },
  { key: "otel", title: "OpenTelemetry Documentation: Signals", url: "https://opentelemetry.io/docs/concepts/signals/", sourceType: "official_doc" },
  { key: "sre-book", title: "Site Reliability Engineering", url: "https://sre.google/sre-book/table-of-contents/", citation: "Beyer, B. et al. O'Reilly, 2016.", sourceType: "book" },
];

export const concepts: SeedConcept[] = [
  { slug: "continuous-integration", name: "Integración continua", kind: "abstract_concept", aliases: ["CI"], summary: "Práctica de integrar cambios con frecuencia y verificarlos automáticamente.", body: "La integración continua combina cambios pequeños en una rama compartida y ejecuta comprobaciones automáticas para detectar incompatibilidades pronto. Requiere una fuente versionada, una construcción reproducible y pruebas que produzcan una señal clara; no implica por sí sola desplegar el resultado.", sources: ["cicd-gitlab"] },
  { slug: "continuous-delivery", name: "Entrega continua", kind: "abstract_concept", aliases: ["CD"], summary: "Práctica que mantiene cada cambio aprobado en condiciones de ser desplegado.", body: "La entrega continua extiende la integración continua hasta producir un artefacto verificable y promoverlo entre entornos mediante un proceso repetible. El despliegue puede conservar una decisión humana; cuando la publicación en producción también es automática se habla habitualmente de despliegue continuo.", sources: ["cicd-gitlab"] },
  { slug: "deployment-pipeline", name: "Pipeline de despliegue", kind: "abstract_concept", aliases: ["Pipeline CI/CD"], summary: "Secuencia automatizada de construcción, verificación y promoción de un cambio.", body: "Un pipeline modela etapas y dependencias que convierten código fuente en un artefacto desplegado. Cada etapa debe dejar resultados observables y detener la promoción ante un fallo. Mantener el mismo artefacto entre entornos reduce diferencias introducidas después de verificarlo.", sources: ["cicd-gitlab"] },
  { slug: "kubernetes", name: "Kubernetes", kind: "tool", aliases: ["K8s"], summary: "Plataforma para declarar y operar cargas contenedorizadas distribuidas.", body: "Kubernetes compara continuamente el estado observado de un clúster con un estado deseado declarado mediante recursos. Programa cargas, reinicia réplicas y conecta servicios, pero depende de imágenes de contenedor y de infraestructura externa para cómputo, red y almacenamiento.", sources: ["k8s-overview"] },
  { slug: "kubernetes-pod", name: "Pod de Kubernetes", kind: "abstract_concept", aliases: ["Pod"], summary: "Unidad mínima desplegable de Kubernetes que agrupa uno o más contenedores.", body: "Un pod reúne contenedores que comparten identidad de red y pueden compartir volúmenes. Kubernetes programa el pod como una unidad efímera: si se reemplaza obtiene una identidad nueva, por lo que las aplicaciones no deben tratar una instancia concreta como un servidor permanente.", sources: ["k8s-pods"] },
  { slug: "kubernetes-service", name: "Servicio de Kubernetes", kind: "abstract_concept", aliases: ["Service"], summary: "Abstracción de red que ofrece un punto de acceso estable a un conjunto cambiante de pods.", body: "Un servicio selecciona pods y presenta una dirección lógica estable aunque sus instancias cambien. Separa el descubrimiento del ciclo de vida efímero de cada pod. No es el proceso de aplicación: define cómo alcanzarlo y cómo repartir tráfico entre extremos disponibles.", sources: ["k8s-services"] },
  { slug: "observability", name: "Observabilidad", kind: "abstract_concept", summary: "Capacidad de investigar el estado interno de un sistema a partir de las señales que produce.", body: "La observabilidad permite formular preguntas nuevas sobre un sistema sin haber previsto cada fallo. Se apoya en telemetría con contexto suficiente, especialmente métricas, registros y trazas. Recoger datos no basta: deben poder correlacionarse y conducir desde un síntoma hasta sus causas probables.", sources: ["otel", "sre-book"] },
  { slug: "metric", name: "Métrica", kind: "abstract_concept", summary: "Medición numérica agregada y etiquetada que evoluciona en el tiempo.", body: "Una métrica representa valores como contadores, niveles o distribuciones asociados a dimensiones controladas. Su coste predecible permite seguir tendencias y alertar, pero la agregación pierde el detalle de una ejecución concreta y una cardinalidad de etiquetas sin límite puede volverla inoperable.", sources: ["otel"] },
  { slug: "log-record", name: "Registro de eventos", kind: "abstract_concept", aliases: ["Log"], summary: "Entrada fechada que describe un evento ocurrido durante la ejecución.", body: "Un registro captura un evento con tiempo, severidad, mensaje y contexto estructurado. Es útil para reconstruir decisiones locales, siempre que conserve identificadores correlacionables y evite datos sensibles. El texto libre aislado dificulta buscar y relacionar eventos entre servicios.", sources: ["otel"] },
  { slug: "distributed-trace", name: "Traza distribuida", kind: "abstract_concept", aliases: ["Trace"], summary: "Representación causal del recorrido de una operación a través de varios componentes.", body: "Una traza distribuida agrupa spans que describen unidades de trabajo y sus relaciones padre-hijo. La propagación de contexto mantiene la identidad de la operación entre procesos y permite localizar latencia y errores en una cadena de servicios que ningún registro local muestra completa.", sources: ["otel"] },
];

export const relations: SeedRelation[] = [
  { source: "continuous-delivery", type: "requires", target: "continuous-integration" },
  { source: "deployment-pipeline", type: "implements", target: "continuous-integration" },
  { source: "deployment-pipeline", type: "implements", target: "continuous-delivery" },
  { source: "kubernetes", type: "uses", target: "container" },
  { source: "kubernetes", type: "uses", target: "container-image" },
  { source: "kubernetes", type: "uses", target: "kubernetes-pod" },
  { source: "kubernetes-service", type: "uses", target: "kubernetes-pod" },
  { source: "observability", type: "uses", target: "metric" },
  { source: "observability", type: "uses", target: "log-record" },
  { source: "observability", type: "uses", target: "distributed-trace" },
];

export const learningPaths: SeedLearningPath[] = [
  { slug: "de-commit-a-produccion", title: "De un commit a producción", description: "Cómo un cambio versionado se verifica, empaqueta y promueve hasta un entorno operativo.", status: "published", blocks: [
    { title: "Partir de un cambio identificable", intro: "La automatización necesita una entrada estable. Git y el commit fijan el contenido exacto que la integración continua debe construir y verificar.", concepts: [{ slug: "git", role: "primary" }, { slug: "commit", role: "primary" }, { slug: "continuous-integration", role: "support" }] },
    { title: "Verificar cada integración", intro: "La integración continua convierte cada cambio compartido en una señal rápida sobre construcción y pruebas antes de permitir que avance.", concepts: [{ slug: "continuous-integration", role: "primary" }, { slug: "deployment-pipeline", role: "support" }] },
    { title: "Producir un artefacto", intro: "El pipeline debe promover una pieza inmutable, no reconstruir resultados distintos en cada entorno. La imagen de contenedor proporciona esa frontera verificable.", concepts: [{ slug: "deployment-pipeline", role: "primary" }, { slug: "container-image", role: "primary" }, { slug: "container-registry", role: "support" }] },
    { title: "Entregar de forma repetible", intro: "La entrega continua conecta verificaciones y artefactos con una promoción controlada. Kubernetes consume la imagen y reconcilia el despliegue declarado.", concepts: [{ slug: "continuous-delivery", role: "primary" }, { slug: "kubernetes", role: "primary" }, { slug: "container-image", role: "support" }] },
  ] },
  { slug: "operar-un-servicio-observable", title: "Operar un servicio observable", description: "De una carga efímera a señales correlacionadas para detectar y explicar fallos.", status: "published", blocks: [
    { title: "Desplegar unidades efímeras", intro: "Kubernetes opera pods reemplazables en lugar de servidores con identidad permanente. Comprender esa unidad evita guardar estado o dependencias en una instancia concreta.", concepts: [{ slug: "kubernetes", role: "primary" }, { slug: "kubernetes-pod", role: "primary" }, { slug: "container", role: "support" }] },
    { title: "Mantener un destino estable", intro: "Los pods cambian durante despliegues y recuperaciones. El servicio desacopla a los clientes de esas identidades efímeras y selecciona extremos disponibles.", concepts: [{ slug: "kubernetes-service", role: "primary" }, { slug: "kubernetes-pod", role: "support" }] },
    { title: "Detectar síntomas", intro: "Las métricas resumen el comportamiento en el tiempo y permiten reconocer tendencias, saturación y errores sin inspeccionar cada evento individual.", concepts: [{ slug: "metric", role: "primary" }, { slug: "observability", role: "support" }] },
    { title: "Explicar una operación", intro: "Los registros aportan detalle local y las trazas conservan el recorrido causal entre componentes. Correlacionarlos convierte una alerta en una investigación reproducible.", concepts: [{ slug: "log-record", role: "primary" }, { slug: "distributed-trace", role: "primary" }, { slug: "observability", role: "primary" }] },
  ] },
];
