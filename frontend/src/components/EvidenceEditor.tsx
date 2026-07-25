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

export interface EvidenceDraft {
  title: string;
  url: string;
  sourceType: SourceTypeCode;
}

const SOURCE_TYPES: Array<{ value: SourceTypeCode; label: string }> = [
  { value: "rfc", label: "RFC" },
  { value: "official_doc", label: "Documentacion oficial" },
  { value: "book", label: "Libro" },
  { value: "paper", label: "Articulo" },
  { value: "course", label: "Curso" },
  { value: "other", label: "Otra" },
];

interface Props {
  value: EvidenceDraft[];
  onChange: (value: EvidenceDraft[]) => void;
}

export function EvidenceEditor({ value, onChange }: Props) {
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
            aria-label="Tipo de fuente"
          >
            {SOURCE_TYPES.map((type) => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
          </select>
          <input
            value={item.title}
            onChange={(e) => update(index, { title: e.target.value })}
            placeholder="RFC 9000: QUIC"
            aria-label="Titulo de la fuente"
          />
          <input
            value={item.url}
            onChange={(e) => update(index, { url: e.target.value })}
            placeholder="https://…  (o dejalo vacio y el titulo hara de cita)"
            aria-label="URL de la fuente"
          />
          <button
            type="button"
            className="button is-quiet"
            onClick={() => onChange(value.filter((_, i) => i !== index))}
            aria-label={`Quitar la fuente ${index + 1}`}
          >
            Quitar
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
        Anadir fuente
      </button>
    </div>
  );
}
