import type { LearningPathDifficulty, LearningPathType } from "../../db/schema.js";

export interface SeedRouteMetadata {
  type: LearningPathType;
  difficulty: LearningPathDifficulty;
}

/** Clasificación editorial canónica de todas las rutas distribuidas con Xpansive. */
export const SEED_ROUTE_METADATA = {
  "fundamentos-redes": { type: "fundamentals", difficulty: "beginner" },
  "de-url-a-respuesta": { type: "practical-architectural", difficulty: "intermediate" },
  "como-funciona-un-contenedor": { type: "specialized", difficulty: "intermediate" },
  "como-funciona-git": { type: "specialized", difficulty: "beginner" },
  "de-python-a-proceso": { type: "cross-cutting", difficulty: "intermediate" },
  "viaje-de-un-paquete": { type: "cross-cutting", difficulty: "intermediate" },
  "web-moderna-y-confianza": { type: "cross-cutting", difficulty: "intermediate" },
  "de-dockerfile-a-aplicacion": { type: "practical-architectural", difficulty: "intermediate" },
  "fundamentos-bases-de-datos": { type: "fundamentals", difficulty: "beginner" },
  "de-consulta-a-transaccion": { type: "specialized", difficulty: "intermediate" },
  "persistencia-fiable-para-un-backend": { type: "practical-architectural", difficulty: "intermediate" },
  "de-commit-a-produccion": { type: "main", difficulty: "intermediate" },
  "operar-un-servicio-observable": { type: "practical-architectural", difficulty: "intermediate" },
  "disenar-una-api-mantenible": { type: "main", difficulty: "intermediate" },
  "estrategia-de-pruebas": { type: "specialized", difficulty: "intermediate" },
  "decisiones-y-modulos-de-software": { type: "fundamentals", difficulty: "intermediate" },
  "fundamentos-de-infraestructura-cloud": { type: "fundamentals", difficulty: "beginner" },
  "infraestructura-elastica-y-repetible": { type: "main", difficulty: "intermediate" },
  "datos-duraderos-en-computo-efimero": { type: "cross-cutting", difficulty: "intermediate" },
  "principios-del-modelo-cloud": { type: "fundamentals", difficulty: "beginner" },
  "fundamentos-del-frontend": { type: "fundamentals", difficulty: "beginner" },
  "aplicaciones-moviles-resilientes": { type: "practical-architectural", difficulty: "intermediate" },
  "de-documento-web-a-experiencia": { type: "cross-cutting", difficulty: "intermediate" },
  "de-datos-a-modelo": { type: "main", difficulty: "beginner" },
  "fundamentos-ia-generativa": { type: "fundamentals", difficulty: "beginner" },
  "del-almacen-al-analisis": { type: "main", difficulty: "intermediate" },
  "fundamentos-sistemas-distribuidos": { type: "fundamentals", difficulty: "intermediate" },
  "procesamiento-asincrono": { type: "specialized", difficulty: "intermediate" },
  "servir-datos-con-baja-latencia": { type: "specialized", difficulty: "advanced" },
  "disenar-productos-usables": { type: "main", difficulty: "beginner" },
  "del-hardware-al-iot": { type: "cross-cutting", difficulty: "intermediate" },
  "fundamentos-graficos-interactivos": { type: "fundamentals", difficulty: "intermediate" },
  "de-la-escena-al-pixel": { type: "specialized", difficulty: "intermediate" },
  "fundamentos-y-modelado-de-amenazas": { type: "fundamentals", difficulty: "beginner" },
  "identidad-y-acceso": { type: "main", difficulty: "intermediate" },
  "seguridad-de-aplicaciones-y-operaciones": { type: "cross-cutting", difficulty: "advanced" },
  "estructuras-de-datos-fundamentales": { type: "fundamentals", difficulty: "beginner" },
  "analizar-y-recorrer-algoritmos": { type: "main", difficulty: "intermediate" },
  "elegir-estructuras-por-sus-costes": { type: "practical-architectural", difficulty: "intermediate" },
  "razonar-sobre-el-coste-de-un-algoritmo": { type: "fundamentals", difficulty: "intermediate" },
  "de-instrucciones-a-memoria": { type: "main", difficulty: "intermediate" },
  "concurrencia-segura": { type: "specialized", difficulty: "advanced" },
  "tipos-memoria-y-runtime": { type: "main", difficulty: "intermediate" },
  "paradigmas-de-programacion": { type: "main", difficulty: "beginner" },
  "funciones-valores-y-efectos": { type: "fundamentals", difficulty: "intermediate" },
  "construir-un-backend-web": { type: "main", difficulty: "intermediate" },
  "entrega-y-comunicacion-web": { type: "specialized", difficulty: "intermediate" },
  "construir-una-plataforma-de-datos": { type: "main", difficulty: "intermediate" },
  "construir-rag-evaluable": { type: "practical-architectural", difficulty: "advanced" },
  "gobernar-datos-de-extremo-a-extremo": { type: "cross-cutting", difficulty: "advanced" },
  "privacidad-desde-el-diseno": { type: "fundamentals", difficulty: "beginner" },
  "disenar-tecnologia-responsable": { type: "cross-cutting", difficulty: "intermediate" },
  "software-abierto-y-sostenible": { type: "cross-cutting", difficulty: "intermediate" },
  "analisis-de-trafico": { type: "specialized", difficulty: "intermediate" },
  "seguridad-web": { type: "practical-architectural", difficulty: "intermediate" },
  "confianza-criptografica": { type: "specialized", difficulty: "intermediate" },
  "aislamiento-de-contenedores": { type: "specialized", difficulty: "advanced" },
  "fundamentos-del-aprendizaje-profundo": { type: "fundamentals", difficulty: "intermediate" },
  "vision-por-computador-con-redes-profundas": { type: "specialized", difficulty: "intermediate" },
  "del-texto-a-los-modelos-de-lenguaje": { type: "main", difficulty: "intermediate" },
  "construir-y-gobernar-sistemas-de-ia-generativa": { type: "practical-architectural", difficulty: "advanced" },
} as const satisfies Record<string, SeedRouteMetadata>;

export function seedRouteMetadata(slug: string): SeedRouteMetadata {
  const metadata = SEED_ROUTE_METADATA[slug as keyof typeof SEED_ROUTE_METADATA];
  if (metadata === undefined) throw new Error(`La ruta seed "${slug}" no tiene clasificación editorial.`);
  return metadata;
}
