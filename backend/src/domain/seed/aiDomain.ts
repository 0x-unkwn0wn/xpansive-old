import type { SeedConcept, SeedLearningPath, SeedRelation, SeedSource } from "./csDomain.js";

/**
 * Área "Inteligencia Artificial": profundiza en aprendizaje profundo, visión
 * por computador, procesamiento del lenguaje y sistemas de IA generativa.
 *
 * Se siembra sobre el catálogo ya existente en vez de repetirlo: reutiliza
 * "machine-learning", "neural-network", "supervised-learning",
 * "generative-ai", "model-evaluation" y "mlops" (área data-ai),
 * "retrieval-augmented-generation" (data-platforms) y "algorithmic-bias" /
 * "explainability" (responsible-tech). Por eso este seed debe correr después
 * de seedModernDomains y seedExpansionDomains (ver backend/package.json).
 */
export const domainCode = "ai";
export const domainName = "Inteligencia Artificial";
export const domainDescription =
  "Aprendizaje profundo, visión por computador, procesamiento del lenguaje y sistemas de IA generativa evaluables y gobernables.";

export const sources: SeedSource[] = [
  { key: "deep-learning-book", title: "Deep Learning", citation: "Goodfellow, I., Bengio, Y. y Courville, A. MIT Press, 2016.", sourceType: "book" },
  { key: "rl-book", title: "Reinforcement Learning: An Introduction", citation: "Sutton, R. S. y Barto, A. G. MIT Press, 2nd ed., 2018.", sourceType: "book" },
  { key: "alexnet", title: "ImageNet Classification with Deep Convolutional Neural Networks", url: "https://papers.nips.cc/paper/4824-imagenet-classification-with-deep-convolutional-neural-networks", sourceType: "paper" },
  { key: "slp", title: "Speech and Language Processing", url: "https://web.stanford.edu/~jurafsky/slp3/", citation: "Jurafsky, D. y Martin, J. H. 3rd ed. draft, 2024.", sourceType: "book" },
  { key: "transformer-paper", title: "Attention Is All You Need", url: "https://arxiv.org/abs/1706.03762", sourceType: "paper" },
  // Mismo titulo que en data-ai (modernDomains.ts): se reutiliza la fuente ya
  // sembrada en vez de duplicarla, tal como resuelve seedArea por titulo.
  { key: "nist-ai", title: "NIST AI Risk Management Framework 1.0", url: "https://www.nist.gov/itl/ai-risk-management-framework", sourceType: "official_doc" },
];

export const concepts: SeedConcept[] = [
  { slug: "deep-learning", name: "Aprendizaje profundo", kind: "abstract_concept", aliases: ["Deep learning"], summary: "Rama del aprendizaje automático que apila capas de representación para aprender directamente de datos sin ingeniería manual de características.", body: "El aprendizaje profundo entrena redes con muchas capas para transformar datos crudos en representaciones cada vez más abstractas. Sustituye buena parte del diseño manual de características por capas aprendidas, a costa de requerir más datos, cómputo y cuidado para evitar que memorice en vez de generalizar.", sources: ["deep-learning-book"] },
  { slug: "unsupervised-learning", name: "Aprendizaje no supervisado", kind: "abstract_concept", summary: "Aprendizaje que descubre estructura en datos sin contar con una etiqueta objetivo.", body: "El aprendizaje no supervisado busca patrones, agrupaciones o representaciones compactas a partir de datos sin etiquetar. Al no existir una respuesta correcta conocida, evaluar sus resultados exige criterios indirectos y suele depender más de la interpretación humana que el aprendizaje supervisado.", sources: ["deep-learning-book"] },
  { slug: "reinforcement-learning", name: "Aprendizaje por refuerzo", kind: "abstract_concept", aliases: ["RL"], summary: "Aprendizaje en el que un agente elige acciones en un entorno para maximizar una señal de recompensa acumulada.", body: "En aprendizaje por refuerzo un agente interactúa con un entorno, recibe recompensas y ajusta su política de decisión para maximizarlas a largo plazo. El equilibrio entre explorar opciones nuevas y explotar lo ya conocido, junto con recompensas mal diseñadas, son fuentes frecuentes de comportamiento no deseado.", sources: ["rl-book"] },
  { slug: "overfitting", name: "Sobreajuste", kind: "abstract_concept", aliases: ["Overfitting"], summary: "Fallo por el que un modelo ajusta particularidades del conjunto de entrenamiento en vez de patrones que generalizan.", body: "Un modelo sobreajustado reduce el error de entrenamiento mientras empeora en datos nuevos, porque memoriza ruido específico de esa muestra. Separar datos de validación, limitar la capacidad del modelo y aplicar regularización son formas habituales de detectarlo y contenerlo.", sources: ["deep-learning-book"] },
  { slug: "gradient-descent", name: "Descenso de gradiente", kind: "algorithm", summary: "Método iterativo de optimización que ajusta parámetros en la dirección que más reduce una función de pérdida.", body: "El descenso de gradiente actualiza los parámetros de un modelo dando pasos proporcionales al gradiente negativo de la pérdida. La tasa de aprendizaje y variantes que usan lotes o momento condicionan si el proceso converge, oscila o queda atrapado en una región poco útil.", sources: ["deep-learning-book"] },
  { slug: "backpropagation", name: "Retropropagación", kind: "algorithm", aliases: ["Backpropagation"], summary: "Algoritmo que calcula el gradiente de la pérdida respecto a cada parámetro de una red aplicando la regla de la cadena hacia atrás.", body: "La retropropagación recorre la red desde la salida hacia la entrada acumulando derivadas parciales capa por capa. Ese gradiente calculado de forma eficiente es lo que el descenso de gradiente utiliza para actualizar los pesos en cada iteración de entrenamiento.", sources: ["deep-learning-book"] },
  { slug: "convolutional-neural-network", name: "Red neuronal convolucional", kind: "abstract_concept", aliases: ["CNN"], summary: "Red neuronal que aplica filtros compartidos sobre regiones locales para explotar la estructura espacial de los datos.", body: "Una red convolucional desliza filtros aprendidos sobre la entrada para detectar patrones locales -bordes, texturas, formas- que capas posteriores combinan en representaciones más abstractas. Compartir parámetros entre posiciones reduce el número de pesos frente a una red totalmente conectada y aprovecha que un patrón útil en una zona de la imagen suele serlo en otra.", sources: ["alexnet"] },
  { slug: "computer-vision", name: "Visión por computador", kind: "abstract_concept", summary: "Campo de la IA dedicado a extraer información e interpretación a partir de imágenes o vídeo.", body: "La visión por computador cubre tareas como clasificación, detección y segmentación sobre imágenes o vídeo. Las redes convolucionales y arquitecturas más recientes basadas en atención dominan el estado del arte, pero su rendimiento depende de la calidad, diversidad y representatividad de los datos de entrenamiento.", sources: ["alexnet"] },
  { slug: "natural-language-processing", name: "Procesamiento del lenguaje natural", kind: "abstract_concept", aliases: ["NLP", "PLN"], summary: "Disciplina que combina lingüística e IA para que un sistema procese, interprete o genere lenguaje humano.", body: "El procesamiento del lenguaje natural convierte texto u audio en representaciones que un sistema puede analizar, y también genera lenguaje a partir de esas representaciones. Ambigüedad, contexto y variación entre idiomas y registros hacen que ninguna tarea del área se resuelva solo con reglas fijas.", sources: ["slp"] },
  { slug: "tokenization", name: "Tokenización", kind: "abstract_concept", summary: "Segmentación de texto en unidades discretas que un modelo de lenguaje puede procesar numéricamente.", body: "Tokenizar divide el texto en palabras, subpalabras o caracteres según un vocabulario fijo, y asigna a cada unidad un identificador numérico. La granularidad elegida afecta el tamaño del vocabulario, cómo se manejan palabras desconocidas y cuántos tokens necesita un mismo texto para representarse.", sources: ["slp"] },
  { slug: "attention-mechanism", name: "Mecanismo de atención", kind: "abstract_concept", aliases: ["Self-attention"], summary: "Mecanismo que pondera la relevancia de cada elemento de una secuencia respecto a los demás al calcular una representación.", body: "La atención calcula, para cada posición de una secuencia, una combinación ponderada de las demás posiciones según su relevancia mutua. Esa ponderación se aprende de los datos y permite modelar dependencias entre elementos distantes sin depender de un recorrido estrictamente secuencial.", sources: ["transformer-paper"] },
  { slug: "transformer-architecture", name: "Arquitectura transformer", kind: "abstract_concept", aliases: ["Transformer"], summary: "Arquitectura de red neuronal basada enteramente en mecanismos de atención, sin recurrencia ni convolución.", body: "El transformer procesa una secuencia completa en paralelo combinando capas de atención con proyecciones simples, lo que facilita entrenar en más datos y hardware paralelo que las arquitecturas recurrentes que sustituyó. Se ha convertido en la base de la mayoría de los modelos de lenguaje y de varios modelos de visión recientes.", sources: ["transformer-paper"] },
  { slug: "large-language-model", name: "Modelo de lenguaje de gran escala", kind: "abstract_concept", aliases: ["LLM"], summary: "Modelo de lenguaje con miles de millones de parámetros entrenado sobre grandes volúmenes de texto para predecir y generar lenguaje.", body: "Un modelo de lenguaje de gran escala aprende regularidades estadísticas del lenguaje a partir de enormes corpus de texto, típicamente mediante una arquitectura transformer. Su escala le permite realizar tareas para las que no fue entrenado explícitamente, pero no garantiza que sus salidas sean correctas, actuales ni verificables sin evaluación adicional.", sources: ["transformer-paper"] },
  { slug: "fine-tuning", name: "Ajuste fino", kind: "abstract_concept", aliases: ["Fine-tuning"], summary: "Continuación del entrenamiento de un modelo preentrenado sobre un conjunto de datos más pequeño y específico.", body: "El ajuste fino parte de los pesos de un modelo ya entrenado y los adapta a una tarea o dominio concreto con muchos menos datos y cómputo que entrenar desde cero. Un ajuste mal dosificado puede degradar capacidades generales que el modelo ya tenía, un efecto conocido como olvido catastrófico.", sources: ["deep-learning-book"] },
  { slug: "transfer-learning", name: "Aprendizaje por transferencia", kind: "abstract_concept", summary: "Reutilización de conocimiento aprendido en una tarea o dominio de origen para mejorar el aprendizaje en una tarea distinta.", body: "El aprendizaje por transferencia parte de representaciones aprendidas en una tarea con abundantes datos y las reutiliza como punto de partida para otra con menos datos disponibles. El ajuste fino es su forma más común en redes neuronales, pero transferir conocimiento entre dominios muy distintos puede aportar poco o incluso perjudicar.", sources: ["deep-learning-book"] },
  { slug: "prompt-engineering", name: "Ingeniería de prompts", kind: "abstract_concept", summary: "Práctica de diseñar y ajustar instrucciones de entrada para obtener el comportamiento deseado de un modelo de lenguaje.", body: "La ingeniería de prompts formula instrucciones, ejemplos y contexto para dirigir la salida de un modelo sin modificar sus parámetros. Es sensible a cambios de redacción y de versión del modelo, por lo que sus resultados deben evaluarse de forma sistemática en vez de confiar en pruebas puntuales.", sources: ["nist-ai"] },
  { slug: "hallucination", name: "Alucinación", kind: "abstract_concept", aliases: ["Alucinación de modelo"], summary: "Salida de un modelo generativo que resulta fluida y segura pero no está respaldada por sus datos de entrenamiento ni por el contexto dado.", body: "Una alucinación aparece cuando un modelo generativo produce información plausible en la forma pero falsa o inventada en el contenido, sin que el modelo distinga internamente ese caso de una respuesta correcta. Aportar contexto verificable, citar fuentes y evaluar contra hechos conocidos reduce el riesgo sin eliminarlo.", sources: ["nist-ai"] },
  { slug: "ai-agent", name: "Agente de IA", kind: "abstract_concept", aliases: ["Agente autónomo"], summary: "Sistema que usa un modelo para decidir y ejecutar una secuencia de acciones hacia un objetivo, en vez de producir una única respuesta.", body: "Un agente de IA combina un modelo de decisión con herramientas, memoria y un bucle que observa resultados intermedios para decidir el siguiente paso. Delegar acciones reales -no solo texto- exige límites explícitos, supervisión y manejo de errores porque un paso equivocado puede propagarse al siguiente.", sources: ["nist-ai"] },
  { slug: "ai-alignment", name: "Alineación de IA", kind: "abstract_concept", aliases: ["AI alignment"], summary: "Conjunto de prácticas para que el comportamiento de un sistema de IA se corresponda con los objetivos y valores de quienes lo despliegan.", body: "Alinear un sistema de IA busca que optimizar su objetivo declarado no produzca comportamientos dañinos o no previstos por atajos que técnicamente cumplen la métrica. Combina evaluación continua, retroalimentación humana y límites operativos, y sigue siendo un problema abierto a medida que los sistemas ganan autonomía.", sources: ["nist-ai"] },
];

export const relations: SeedRelation[] = [
  { source: "deep-learning", type: "part_of", target: "machine-learning" },
  { source: "deep-learning", type: "requires", target: "neural-network" },
  { source: "unsupervised-learning", type: "part_of", target: "machine-learning" },
  { source: "unsupervised-learning", type: "compares_with", target: "supervised-learning" },
  { source: "reinforcement-learning", type: "part_of", target: "machine-learning" },
  { source: "overfitting", type: "requires", target: "machine-learning" },
  { source: "neural-network", type: "requires", target: "backpropagation" },
  { source: "backpropagation", type: "requires", target: "gradient-descent" },
  { source: "convolutional-neural-network", type: "implements", target: "neural-network" },
  { source: "convolutional-neural-network", type: "part_of", target: "deep-learning" },
  { source: "computer-vision", type: "uses", target: "convolutional-neural-network" },
  { source: "computer-vision", type: "uses", target: "deep-learning" },
  { source: "computer-vision", type: "compares_with", target: "natural-language-processing" },
  { source: "natural-language-processing", type: "uses", target: "machine-learning" },
  { source: "natural-language-processing", type: "requires", target: "tokenization" },
  { source: "attention-mechanism", type: "part_of", target: "transformer-architecture" },
  { source: "transformer-architecture", type: "implements", target: "neural-network" },
  { source: "large-language-model", type: "implements", target: "transformer-architecture" },
  { source: "large-language-model", type: "part_of", target: "generative-ai" },
  { source: "large-language-model", type: "requires", target: "tokenization" },
  { source: "fine-tuning", type: "implements", target: "transfer-learning" },
  { source: "fine-tuning", type: "uses", target: "large-language-model" },
  { source: "transfer-learning", type: "uses", target: "neural-network" },
  { source: "prompt-engineering", type: "uses", target: "large-language-model" },
  { source: "large-language-model", type: "produces", target: "hallucination" },
  { source: "ai-agent", type: "uses", target: "large-language-model" },
  { source: "ai-agent", type: "uses", target: "retrieval-augmented-generation" },
  { source: "ai-agent", type: "uses", target: "reinforcement-learning" },
  { source: "ai-alignment", type: "secures", target: "ai-agent" },
  { source: "ai-alignment", type: "uses", target: "model-evaluation" },
  { source: "ai-alignment", type: "uses", target: "algorithmic-bias" },
  { source: "ai-alignment", type: "uses", target: "explainability" },
  { source: "mlops", type: "uses", target: "fine-tuning" },
];

export const learningPaths: SeedLearningPath[] = [
  {
    slug: "fundamentos-del-aprendizaje-profundo",
    title: "Fundamentos del aprendizaje profundo",
    description: "De redes de muchas capas a un entrenamiento que generaliza más allá del conjunto de entrenamiento.",
    status: "published",
    blocks: [
      { title: "Apilar capas de representación", intro: "El aprendizaje profundo extiende el aprendizaje automático con redes de muchas capas que aprenden representaciones directamente de los datos.", concepts: [{ slug: "machine-learning", role: "support" }, { slug: "deep-learning", role: "primary" }, { slug: "neural-network", role: "support" }] },
      { title: "Calcular y aplicar el gradiente", intro: "Entrenar una red exige propagar el error hacia atrás y usar ese gradiente para corregir los parámetros en la dirección que más reduce la pérdida.", concepts: [{ slug: "backpropagation", role: "primary" }, { slug: "gradient-descent", role: "primary" }] },
      { title: "Vigilar la generalización", intro: "Un modelo que reduce su error de entrenamiento no garantiza servir bien datos nuevos; distinguir ambas cosas es central para confiar en un modelo.", concepts: [{ slug: "overfitting", role: "primary" }, { slug: "model-evaluation", role: "support" }] },
      { title: "Elegir cómo se aprende", intro: "Supervisión, ausencia de etiquetas y recompensa son formas distintas de plantear qué debe aprender un modelo antes de decidir su arquitectura.", concepts: [{ slug: "supervised-learning", role: "support" }, { slug: "unsupervised-learning", role: "primary" }, { slug: "reinforcement-learning", role: "primary" }] },
    ],
  },
  {
    slug: "vision-por-computador-con-redes-profundas",
    title: "Visión por computador con redes profundas",
    description: "Cómo las redes convolucionales convierten píxeles en representaciones útiles para clasificar, detectar y evaluar.",
    status: "published",
    blocks: [
      { title: "Compartir filtros sobre la imagen", intro: "Las redes convolucionales explotan la estructura espacial de una imagen compartiendo los mismos filtros aprendidos en distintas regiones.", concepts: [{ slug: "deep-learning", role: "support" }, { slug: "convolutional-neural-network", role: "primary" }] },
      { title: "Convertir ver en una tarea de IA", intro: "La visión por computador organiza tareas como clasificar, detectar y segmentar sobre las representaciones que produce una red convolucional.", concepts: [{ slug: "computer-vision", role: "primary" }, { slug: "convolutional-neural-network", role: "support" }] },
      { title: "Contrastar con otro dominio de datos", intro: "Visión y lenguaje comparten arquitecturas y retos de generalización, aunque procesan tipos de datos con una estructura muy distinta.", concepts: [{ slug: "computer-vision", role: "primary" }, { slug: "natural-language-processing", role: "support" }] },
      { title: "Confirmar antes de confiar", intro: "Ninguna arquitectura sustituye una evaluación explícita frente a datos que el modelo no vio durante el entrenamiento.", concepts: [{ slug: "model-evaluation", role: "primary" }, { slug: "overfitting", role: "support" }] },
    ],
  },
  {
    slug: "del-texto-a-los-modelos-de-lenguaje",
    title: "Del texto a los modelos de lenguaje",
    description: "De tokenizar una frase a modelos de gran escala que se adaptan a tareas nuevas sin reentrenar desde cero.",
    status: "published",
    blocks: [
      { title: "Convertir texto en unidades procesables", intro: "El lenguaje natural es ambiguo y variable; procesarlo empieza por dividir el texto en unidades discretas que un modelo pueda representar numéricamente.", concepts: [{ slug: "natural-language-processing", role: "primary" }, { slug: "tokenization", role: "primary" }] },
      { title: "Ponderar lo relevante de la secuencia", intro: "La atención sustituyó la recurrencia estricta al permitir que cada posición de una secuencia se relacione directamente con cualquier otra.", concepts: [{ slug: "attention-mechanism", role: "primary" }, { slug: "transformer-architecture", role: "primary" }] },
      { title: "Escalar hasta un modelo de lenguaje", intro: "Entrenar un transformer sobre grandes volúmenes de texto produce modelos capaces de generar lenguaje coherente para tareas no vistas explícitamente.", concepts: [{ slug: "large-language-model", role: "primary" }, { slug: "generative-ai", role: "support" }] },
      { title: "Adaptar sin partir de cero", intro: "Transferir lo ya aprendido y ajustarlo con un conjunto de datos más pequeño suele costar mucho menos que entrenar un modelo nuevo desde el principio.", concepts: [{ slug: "transfer-learning", role: "primary" }, { slug: "fine-tuning", role: "primary" }] },
    ],
  },
  {
    slug: "construir-y-gobernar-sistemas-de-ia-generativa",
    title: "Construir y gobernar sistemas de IA generativa",
    description: "De dirigir un modelo con instrucciones a encadenar acciones y responder por su comportamiento.",
    status: "published",
    blocks: [
      { title: "Dirigir el modelo sin reentrenarlo", intro: "Formular instrucciones, ejemplos y contexto permite orientar la salida de un modelo de lenguaje sin tocar sus parámetros.", concepts: [{ slug: "prompt-engineering", role: "primary" }, { slug: "large-language-model", role: "support" }] },
      { title: "Reconocer sus límites", intro: "Un modelo generativo puede producir afirmaciones fluidas y falsas con la misma confianza que las verdaderas; aportar contexto verificable reduce ese riesgo.", concepts: [{ slug: "hallucination", role: "primary" }, { slug: "retrieval-augmented-generation", role: "support" }] },
      { title: "Encadenar decisiones y acciones", intro: "Un agente añade al modelo un bucle que observa resultados intermedios y decide el siguiente paso, en vez de devolver una única respuesta.", concepts: [{ slug: "ai-agent", role: "primary" }, { slug: "retrieval-augmented-generation", role: "support" }, { slug: "reinforcement-learning", role: "support" }] },
      { title: "Responder por el comportamiento del sistema", intro: "Alinear un sistema exige evaluar sesgo, ofrecer explicaciones y comprobar que optimizar la métrica declarada no produzca atajos dañinos.", concepts: [{ slug: "ai-alignment", role: "primary" }, { slug: "algorithmic-bias", role: "support" }, { slug: "explainability", role: "support" }, { slug: "model-evaluation", role: "support" }] },
    ],
  },
];
