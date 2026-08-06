export type TranslationField =
  | "title"
  | "short_description"
  | "long_content"
  | "relationship_label"
  | "interface_label"
  | "entity_name";

export interface TranslationRequest {
  text: string;
  sourceLanguage: string;
  targetLanguage: string;
  entityType?: string;
  field?: TranslationField;
  context?: string;
  style?: string;
}

export interface TranslationProvider {
  translate(text: string, sourceLanguage: string, targetLanguage: string): Promise<string>;
}

const shortFields = new Set<TranslationField>([
  "title", "short_description", "relationship_label", "interface_label", "entity_name",
]);

const editorialGlossary: Record<string, Readonly<Record<string, string>>> = {
  "es:en": {
    "ruta de aprendizaje": "Learning Path",
    "espacio": "Space",
    "concepto": "Concept",
    "relación": "Relationship",
    "memoria": "Memory",
    "instrucción": "Instruction",
    "sistema operativo": "Operating System",
  },
};

export function buildTranslationHints(input: TranslationRequest): string[] {
  const hints: string[] = [];
  if (input.sourceLanguage === "es" && input.targetLanguage === "en" && input.field === "title") {
    if (/^De\s+.+\s+a\s+.+$/iu.test(input.text.trim())) {
      hints.push('The Spanish title construction "De X a Y" is normally phrased as "From X to Y".');
    }
    if (/^C[oó]mo funciona\s+.+$/iu.test(input.text.trim())) {
      hints.push('Phrase this title idiomatically as "How X Works".');
    }
  }
  return hints;
}

export function buildTranslationInstructions(input: TranslationRequest): {
  system: string;
  editorialContext: string[];
  glossary: Readonly<Record<string, string>>;
  linguisticHints: string[];
  text: string;
} {
  const brief = input.field !== undefined && shortFields.has(input.field);
  return {
    system: brief
      ? "Translate the meaning naturally and concisely, never word by word. Preserve technical meaning and return only the translation."
      : "Translate faithfully and naturally. Preserve structure and technical terminology. Return only the translation.",
    editorialContext: [input.entityType, input.field, input.context, input.style].filter((item): item is string => Boolean(item)),
    glossary: editorialGlossary[`${input.sourceLanguage}:${input.targetLanguage}`] ?? {},
    linguisticHints: buildTranslationHints(input),
    text: input.text,
  };
}

function titleCaseEnglish(value: string): string {
  const minor = new Set(["a", "an", "and", "as", "at", "but", "by", "for", "from", "in", "of", "on", "or", "the", "to"]);
  return value.split(/(\s+)/u).map((word, index) => {
    if (/^\s+$/u.test(word)) return word;
    const lower = word.toLocaleLowerCase("en");
    if (index > 0 && minor.has(lower)) return lower;
    return lower.charAt(0).toLocaleUpperCase("en") + lower.slice(1);
  }).join("");
}

function unwrap(value: string): string {
  let result = value.trim();
  const prefix = /^(?:translation|translated text)\s*:\s*/iu;
  result = result.replace(prefix, "").trim();
  const quoted = result.match(/^(?:["“])([^\n]+)(?:["”])$/u);
  return quoted?.[1]?.trim() ?? result;
}

function validate(value: string, input: TranslationRequest): string {
  const result = unwrap(value);
  if (result === "") throw new Error("El traductor local devolvio una respuesta vacia.");
  if (/^(?:here(?:'s| is)\b|sure(?:[,!:]|\b)|the translation is\b)/iu.test(result) || result.includes("\n\n")) {
    throw new Error("El traductor local devolvio explicaciones en vez de solo la traduccion.");
  }
  if (input.sourceLanguage !== input.targetLanguage && result.toLocaleLowerCase() === input.text.trim().toLocaleLowerCase()) {
    const glossary = editorialGlossary[`${input.sourceLanguage}:${input.targetLanguage}`] ?? {};
    if (glossary[input.text.trim().toLocaleLowerCase(input.sourceLanguage)] === undefined) {
      throw new Error("El traductor local devolvio el texto original sin traducir.");
    }
  }
  return result;
}

async function translateSpanishTitle(input: TranslationRequest, provider: TranslationProvider): Promise<string | undefined> {
  const text = input.text.trim();
  const fromTo = text.match(/^De\s+(.+?)\s+a\s+(.+)$/iu);
  if (fromTo?.[1] && fromTo[2]) {
    const [from, to] = await Promise.all([
      provider.translate(fromTo[1], input.sourceLanguage, input.targetLanguage),
      provider.translate(fromTo[2], input.sourceLanguage, input.targetLanguage),
    ]);
    return titleCaseEnglish(`From ${unwrap(from)} to ${unwrap(to)}`);
  }
  const howWorks = text.match(/^C[oó]mo funciona\s+(.+)$/iu);
  if (howWorks?.[1]) {
    const subject = await provider.translate(howWorks[1], input.sourceLanguage, input.targetLanguage);
    return titleCaseEnglish(`How ${unwrap(subject)} Works`);
  }
  return undefined;
}

export async function translateWithContext(input: TranslationRequest, provider: TranslationProvider): Promise<string> {
  if (input.text.length > 100_000) throw new Error("El texto supera el limite de traduccion de 100000 caracteres.");
  const instructions = buildTranslationInstructions(input);
  const exact = instructions.glossary[input.text.trim().toLocaleLowerCase(input.sourceLanguage)];
  if (exact !== undefined) return exact;

  let translated: string | undefined;
  if (input.sourceLanguage === "es" && input.targetLanguage === "en" && input.field === "title") {
    translated = await translateSpanishTitle(input, provider);
  }
  translated ??= await provider.translate(input.text, input.sourceLanguage, input.targetLanguage);
  const validated = validate(translated, input);
  return input.targetLanguage === "en" && input.field === "title" ? titleCaseEnglish(validated) : validated;
}
