import type { SeedConcept, SeedLearningPath, SeedRelation, SeedSource } from "./csDomain.js";

export const domainCode = "software";
export const domainName = "Ingeniería de software";
export const domainDescription = "Diseño, evolución y verificación de sistemas de software mantenibles.";

export const sources: SeedSource[] = [
  { key: "sweng-swebok", title: "SWEBOK Guide V4.0", url: "https://www.computer.org/education/bodies-of-knowledge/software-engineering", sourceType: "official_doc" },
  { key: "rest-fielding", title: "Architectural Styles and the Design of Network-based Software Architectures", url: "https://www.ics.uci.edu/~fielding/pubs/dissertation/top.htm", citation: "Fielding, R. T. Doctoral dissertation, 2000.", sourceType: "paper" },
  { key: "openapi-spec", title: "OpenAPI Specification", url: "https://spec.openapis.org/oas/latest.html", sourceType: "official_doc" },
  { key: "semver", title: "Semantic Versioning 2.0.0", url: "https://semver.org/spec/v2.0.0.html", sourceType: "official_doc" },
  { key: "refactoring", title: "Refactoring: Improving the Design of Existing Code", citation: "Fowler, M. 2nd ed. Addison-Wesley, 2018.", sourceType: "book" },
  { key: "testing-google", title: "Software Engineering at Google: Testing Overview", url: "https://abseil.io/resources/swe-book/html/ch11.html", sourceType: "book" },
];

export const concepts: SeedConcept[] = [
  { slug: "software-architecture", name: "Arquitectura de software", kind: "abstract_concept", summary: "Estructura fundamental de un sistema, sus componentes y las decisiones que condicionan su evolución.", body: "La arquitectura de software describe componentes, responsabilidades, relaciones y restricciones que resultan costosas de cambiar. Sirve para razonar sobre atributos como disponibilidad, seguridad y mantenibilidad. No es solo un diagrama: incluye decisiones y consecuencias verificables en el sistema construido.", sources: ["sweng-swebok"] },
  { slug: "software-module", name: "Módulo de software", kind: "abstract_concept", aliases: ["Módulo"], summary: "Unidad de software con una responsabilidad y una interfaz delimitadas.", body: "Un módulo encapsula una parte del comportamiento y expone una interfaz a sus consumidores. Una frontera útil reduce el conocimiento compartido y permite cambiar la implementación sin propagar detalles. El lenguaje o la plataforma pueden materializarlo como paquete, biblioteca o componente.", sources: ["sweng-swebok"] },
  { slug: "api", name: "API", kind: "abstract_concept", aliases: ["Application Programming Interface"], summary: "Contrato mediante el que un componente ofrece capacidades a otros programas.", body: "Una API define operaciones, datos, errores y reglas de interacción observables por sus consumidores. Puede ser local o remota y adoptar distintos estilos. Tratarla como contrato obliga a gestionar compatibilidad y evolución de forma separada de su implementación interna.", sources: ["openapi-spec"] },
  { slug: "rest", name: "REST", kind: "abstract_concept", aliases: ["Representational State Transfer"], summary: "Estilo arquitectónico para sistemas distribuidos basado en recursos y una interfaz uniforme.", body: "REST combina restricciones como cliente-servidor, ausencia de estado de sesión en el servidor, caché e interfaz uniforme. HTTP facilita implementarlo, pero una API HTTP no es automáticamente REST. El estilo busca que los componentes evolucionen de manera independiente mediante representaciones y semántica compartida.", sources: ["rest-fielding"] },
  { slug: "unit-test", name: "Prueba unitaria", kind: "abstract_concept", summary: "Prueba rápida y aislada de una unidad pequeña de comportamiento.", body: "Una prueba unitaria verifica una decisión de comportamiento con dependencias controladas y una causa de fallo localizada. Su unidad no tiene por qué coincidir con una función: debe ser lo bastante pequeña para ofrecer retroalimentación rápida sin acoplar la prueba a detalles irrelevantes.", sources: ["testing-google"] },
  { slug: "integration-test", name: "Prueba de integración", kind: "abstract_concept", summary: "Prueba que verifica la colaboración real entre varios componentes.", body: "Una prueba de integración atraviesa fronteras como una base de datos, una API o varios módulos para comprobar contratos y configuración. Detecta fallos que el aislamiento oculta, aunque suele costar más y localizar peor la causa que una prueba unitaria.", sources: ["testing-google"] },
  { slug: "end-to-end-test", name: "Prueba de extremo a extremo", kind: "abstract_concept", aliases: ["E2E"], summary: "Prueba del recorrido completo de una capacidad desde una interfaz externa.", body: "Una prueba de extremo a extremo ejercita el sistema desplegado a través de una interfaz cercana a la del usuario. Aporta confianza en la composición completa, pero es más lenta y frágil; por ello conviene reservarla para recorridos críticos y apoyar el diagnóstico con pruebas de menor alcance.", sources: ["testing-google"] },
  { slug: "software-dependency", name: "Dependencia de software", kind: "abstract_concept", aliases: ["Dependencia"], summary: "Componente externo cuyo contrato necesita otro componente para funcionar.", body: "Una dependencia puede ser una biblioteca, servicio, herramienta o plataforma. Introduce capacidades y también compatibilidad, disponibilidad y riesgos de actualización. Declararla y fijar versiones hace reproducible la construcción, pero exige un proceso deliberado para mantenerla.", sources: ["sweng-swebok"] },
  { slug: "semantic-versioning", name: "Versionado semántico", kind: "abstract_concept", aliases: ["SemVer"], summary: "Convención que comunica compatibilidad mediante versiones mayor, menor y de parche.", body: "El versionado semántico asigna MAJOR.MINOR.PATCH a una API pública: mayor para cambios incompatibles, menor para funcionalidad compatible y parche para correcciones compatibles. La señal solo es fiable si el contrato público está definido y el proyecto clasifica honestamente sus cambios.", sources: ["semver"] },
  { slug: "refactoring", name: "Refactorización", kind: "abstract_concept", summary: "Cambio de la estructura interna que conserva el comportamiento observable.", body: "Refactorizar mejora el diseño mediante transformaciones pequeñas que mantienen el comportamiento. Las pruebas aportan la red de seguridad para distinguir una reorganización de un cambio funcional. El objetivo puede ser reducir duplicación, aclarar responsabilidades o preparar una modificación posterior.", sources: ["refactoring"] },
];

export const relations: SeedRelation[] = [
  { source: "software-architecture", type: "uses", target: "software-module" },
  { source: "software-module", type: "exposes", target: "api" },
  { source: "rest", type: "uses", target: "http" },
  { source: "rest", type: "implements", target: "api" },
  { source: "integration-test", type: "requires", target: "unit-test" },
  { source: "end-to-end-test", type: "requires", target: "integration-test" },
  { source: "software-module", type: "uses", target: "software-dependency" },
  { source: "semantic-versioning", type: "uses", target: "api" },
  { source: "refactoring", type: "uses", target: "unit-test" },
  { source: "continuous-integration", type: "uses", target: "integration-test" },
];

export const learningPaths: SeedLearningPath[] = [
  { slug: "disenar-una-api-mantenible", title: "Diseñar una API mantenible", description: "De las fronteras internas a un contrato HTTP que pueda evolucionar.", status: "published", blocks: [
    { title: "Separar responsabilidades", intro: "Antes de publicar operaciones conviene identificar componentes con responsabilidades claras. La arquitectura y los módulos hacen visible dónde debe vivir cada decisión.", concepts: [{ slug: "software-architecture", role: "primary" }, { slug: "software-module", role: "primary" }] },
    { title: "Convertir una frontera en contrato", intro: "Una API expone solo la parte que otros componentes necesitan y permite mantener privada la implementación del módulo.", concepts: [{ slug: "api", role: "primary" }, { slug: "software-module", role: "support" }] },
    { title: "Aplicar un estilo web", intro: "REST aporta restricciones para diseñar recursos e interacciones sobre HTTP sin confundir el protocolo con el contrato de la aplicación.", concepts: [{ slug: "rest", role: "primary" }, { slug: "http", role: "primary" }, { slug: "api", role: "support" }] },
    { title: "Evolucionar sin sorprender", intro: "Una API pública necesita comunicar compatibilidad. El versionado semántico convierte el impacto del cambio en una señal consumible por sus dependencias.", concepts: [{ slug: "semantic-versioning", role: "primary" }, { slug: "software-dependency", role: "primary" }, { slug: "api", role: "support" }] },
  ] },
  { slug: "estrategia-de-pruebas", title: "Construir una estrategia de pruebas", description: "Cómo combinar alcance, velocidad y confianza desde una unidad hasta el sistema completo.", status: "published", blocks: [
    { title: "Localizar fallos rápido", intro: "Las pruebas unitarias cubren decisiones pequeñas con una señal veloz y precisa que puede ejecutarse en cada cambio.", concepts: [{ slug: "unit-test", role: "primary" }, { slug: "continuous-integration", role: "support" }] },
    { title: "Cruzar fronteras reales", intro: "Las integraciones descubren incompatibilidades en contratos, persistencia y configuración que una unidad aislada no puede observar.", concepts: [{ slug: "integration-test", role: "primary" }, { slug: "api", role: "support" }, { slug: "database-transaction", role: "support" }] },
    { title: "Verificar recorridos críticos", intro: "Una prueba E2E comprueba la composición final, pero su coste obliga a seleccionar pocos recorridos valiosos y mantener capas inferiores sólidas.", concepts: [{ slug: "end-to-end-test", role: "primary" }, { slug: "integration-test", role: "support" }] },
    { title: "Cambiar con seguridad", intro: "Con retroalimentación en varios niveles, la refactorización puede mejorar el diseño sin mezclar ese trabajo con cambios de comportamiento.", concepts: [{ slug: "refactoring", role: "primary" }, { slug: "unit-test", role: "primary" }, { slug: "continuous-integration", role: "support" }] },
  ] },
];
