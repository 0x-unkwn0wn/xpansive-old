/**
 * Editor de fuentes de una propuesta.
 *
 * Solo permite declarar fuentes NUEVAS, que es el caso comun: quien escribe un
 * concepto tiene delante la RFC o el manual que esta citando. Reutilizar una
 * fuente ya registrada por su id se puede hacer por la API; el backend ademas
 * deduplica por titulo y tipo al fusionar, asi que citar dos veces la misma RFC
 * no crea dos filas.
 */
import type { SourceTypeCode } from "../api/types.js";
import { useI18n } from "../i18n.js";

export interface EvidenceDraft {
  title: string;
  url: string;
  sourceType: SourceTypeCode;
}

const SOURCE_TYPES: Array<{ value: SourceTypeCode; label: string }> = [
  { value: "rfc", label: "RFC" },
  { value: "official_doc", label: "Documentación oficial" },
  { value: "book", label: "Libro" },
  { value: "paper", label: "Artículo" },
  { value: "course", label: "Curso" },
  { value: "other", label: "Otra" },
];

interface Props {
  value: EvidenceDraft[];
  onChange: (value: EvidenceDraft[]) => void;
}

export function EvidenceEditor({ value, onChange }: Props) {
  const { locale } = useI18n(); const en = locale === "en";
  const labels: Record<SourceTypeCode, string> = en
    ? { rfc: "RFC", official_doc: "Official documentation", book: "Book", paper: "Paper", course: "Course", other: "Other" }
    : Object.fromEntries(SOURCE_TYPES.map((item) => [item.value, item.label])) as Record<SourceTypeCode, string>;
  function update(index: number, patch: Partial<EvidenceDraft>): void {
    onChange(value.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  return (
    <div className="evidence-editor">
      {value.map((item, index) => (
        <div className="evidence-row" key={index}>
          <select
            value={item.sourceType}
            onChange={(e) => update(index, { sourceType: e.target.value as SourceTypeCode })}
            aria-label={en ? "Source type" : "Tipo de fuente"}
          >
            {SOURCE_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {labels[type.value]}
              </option>
            ))}
          </select>
          <input
            value={item.title}
            onChange={(e) => update(index, { title: e.target.value })}
            placeholder="RFC 9000: QUIC"
            aria-label={en ? "Source title" : "Título de la fuente"}
          />
          <input
            value={item.url}
            onChange={(e) => update(index, { url: e.target.value })}
            placeholder={en ? "https://…  (or leave empty to use the title as the citation)" : "https://…  (o déjalo vacío y el título hará de cita)"}
            aria-label={en ? "Source URL" : "URL de la fuente"}
          />
          <button
            type="button"
            className="button is-quiet"
            onClick={() => onChange(value.filter((_, i) => i !== index))}
            aria-label={`${en ? "Remove source" : "Quitar la fuente"} ${index + 1}`}
          >
            {en ? "Remove" : "Quitar"}
          </button>
        </div>
      ))}

      <button
        type="button"
        className="button is-quiet"
        onClick={() =>
          onChange([...value, { title: "", url: "", sourceType: "official_doc" }])
        }
      >
        {en ? "Add source" : "Añadir fuente"}
      </button>
    </div>
  );
}
