import { useRef, type ReactNode, type UIEvent } from "react";
import type { Proposal } from "../api/types.js";
import { RelationWire } from "./RelationWire.js";
import { styleFor, type RelationStyleMap } from "../relationStyle.js";
import { useI18n } from "../i18n.js";

type DiffRelation = NonNullable<Proposal["diff"]["changes"][number]["relation"]>;

type Value = Proposal["diff"]["changes"][number]["before"];

interface Token {
  text: string;
  unchanged: boolean;
}

/**
 * LCS pequeno para resaltar palabras, no caracteres. En documentos enormes el
 * coste cuadratico no aporta claridad: se marca cada lado entero como cambio.
 */
function changedTokens(before: string, after: string): [Token[], Token[]] {
  const tokenize = (value: string) =>
    value.match(/\S+\s*|\s+/g) ?? [];
  const left = tokenize(before);
  const right = tokenize(after);
  if (left.length * right.length > 250_000) {
    return [left.map((text) => ({ text, unchanged: false })), right.map((text) => ({ text, unchanged: false }))];
  }

  const lengths = Array.from({ length: left.length + 1 }, () => new Uint16Array(right.length + 1));
  for (let i = left.length - 1; i >= 0; i -= 1) {
    for (let j = right.length - 1; j >= 0; j -= 1) {
      lengths[i]![j] = left[i] === right[j]
        ? lengths[i + 1]![j + 1]! + 1
        : Math.max(lengths[i + 1]![j]!, lengths[i]![j + 1]!);
    }
  }

  const sameLeft = new Set<number>();
  const sameRight = new Set<number>();
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) {
      sameLeft.add(i); sameRight.add(j); i += 1; j += 1;
    } else if (lengths[i + 1]![j]! >= lengths[i]![j + 1]!) i += 1;
    else j += 1;
  }
  return [
    left.map((text, index) => ({ text, unchanged: sameLeft.has(index) })),
    right.map((text, index) => ({ text, unchanged: sameRight.has(index) })),
  ];
}

function TokenRuns({ tokens, side }: { tokens: Token[]; side: "before" | "after" }) {
  const Change = side === "before" ? "del" : "ins";
  const nodes: ReactNode[] = [];
  let run = "";
  let unchanged = tokens[0]?.unchanged ?? true;
  const flush = (key: number) => {
    if (run === "") return;
    nodes.push(unchanged
      ? <span className="proposal-diff-context" key={key}>{run}</span>
      : <Change className="proposal-diff-emphasis" key={key}>{run}</Change>);
    run = "";
  };
  tokens.forEach((token, index) => {
    if (token.unchanged !== unchanged) { flush(index); unchanged = token.unchanged; }
    run += token.text;
  });
  flush(tokens.length);
  return <>{nodes}</>;
}

function TextValue({ tokens, side }: { tokens: Token[]; side: "before" | "after" }) {
  return <div className="proposal-diff-document"><TokenRuns tokens={tokens} side={side} /></div>;
}

function ArrayValue({ value, other, side }: { value: string[]; other: string[]; side: "before" | "after" }) {
  const otherCounts = new Map<string, number>();
  other.forEach((item) => otherCounts.set(item, (otherCounts.get(item) ?? 0) + 1));
  return <div className="proposal-diff-lines">{value.map((item, index) => {
    const available = otherCounts.get(item) ?? 0;
    const unchanged = available > 0;
    if (unchanged) otherCounts.set(item, available - 1);
    const marker = unchanged ? " " : side === "before" ? "−" : "+";
    const counterpart = other[index] ?? "";
    const [beforeTokens, afterTokens] = changedTokens(
      side === "before" ? item : counterpart,
      side === "after" ? item : counterpart,
    );
    return <div className={`proposal-diff-line ${unchanged ? "is-context" : "is-changed"}`} key={`${index}-${item}`}>
      <span className="proposal-diff-gutter" aria-hidden="true">{marker}</span>
      <span className="proposal-diff-line-content">
        {unchanged
          ? item
          : <TokenRuns tokens={side === "before" ? beforeTokens : afterTokens} side={side} />}
      </span>
    </div>;
  })}</div>;
}

function EmptyValue({ children }: { children: string }) {
  return <div className="proposal-diff-empty">{children}</div>;
}

function DiffPair({ before, after, en }: { before: Value; after: Value; en: boolean }) {
  const beforePanel = useRef<HTMLDivElement>(null);
  const afterPanel = useRef<HTMLDivElement>(null);
  const synchronizing = useRef(false);

  function synchronizeScroll(
    event: UIEvent<HTMLDivElement>,
    target: HTMLDivElement | null,
  ): void {
    if (synchronizing.current || target === null) return;
    const source = event.currentTarget;
    const sourceRange = source.scrollWidth - source.clientWidth;
    const targetRange = target.scrollWidth - target.clientWidth;
    const next = sourceRange > 0 ? (source.scrollLeft / sourceRange) * targetRange : 0;
    if (Math.abs(target.scrollLeft - next) < 1) return;

    synchronizing.current = true;
    target.scrollLeft = next;
    requestAnimationFrame(() => { synchronizing.current = false; });
  }

  const beforeEmpty = before === null || before === "" || (Array.isArray(before) && before.length === 0);
  const afterEmpty = after === null || after === "" || (Array.isArray(after) && after.length === 0);
  let beforeNode: ReactNode;
  let afterNode: ReactNode;

  if (Array.isArray(before) || Array.isArray(after)) {
    const left = Array.isArray(before) ? before : beforeEmpty ? [] : [String(before)];
    const right = Array.isArray(after) ? after : afterEmpty ? [] : [String(after)];
    beforeNode = beforeEmpty ? <EmptyValue>{en ? "Did not exist" : "No existía"}</EmptyValue> : <ArrayValue value={left} other={right} side="before" />;
    afterNode = afterEmpty ? <EmptyValue>{en ? "Removed" : "Se elimina"}</EmptyValue> : <ArrayValue value={right} other={left} side="after" />;
  } else {
    const [left, right] = changedTokens(before ?? "", after ?? "");
    beforeNode = beforeEmpty ? <EmptyValue>{en ? "Did not exist" : "No existía"}</EmptyValue> : <TextValue tokens={left} side="before" />;
    afterNode = afterEmpty ? <EmptyValue>{en ? "Removed" : "Se elimina"}</EmptyValue> : <TextValue tokens={right} side="after" />;
  }

  return <div className="proposal-diff-columns">
    <div
      className="proposal-diff-before"
      ref={beforePanel}
      onScroll={(event) => synchronizeScroll(event, afterPanel.current)}
    >
      <div className="proposal-diff-label"><span aria-hidden="true">−</span> {en ? "Before" : "Antes"}</div>{beforeNode}
    </div>
    <div
      className="proposal-diff-after"
      ref={afterPanel}
      onScroll={(event) => synchronizeScroll(event, beforePanel.current)}
    >
      <div className="proposal-diff-label"><span aria-hidden="true">+</span> {en ? "After" : "Después"}</div>{afterNode}
    </div>
  </div>;
}

/**
 * Resumen visual de una relacion propuesta: el mismo cable que dibuja la
 * ficha y el mapa, no el texto "origen —tipo→ destino" que antes era la unica
 * forma de leerla aqui. `before`/`after` en `DiffPair` siguen debajo, para
 * quien quiera el detalle en texto; esto es lo primero que se lee.
 *
 * Reclasificar (el tipo cambia) pinta un cable por estado, porque el color y
 * el trazo SI cambian. Retirar (el estado cambia, no el tipo) pinta uno solo,
 * apagado: es la misma arista, y decirlo dos veces con el mismo dibujo no
 * añadiria nada que el aviso de "se retira" no diga ya.
 */
function RelationDiffSummary({ relation, styles, en }: { relation: DiffRelation; styles: RelationStyleMap; en: boolean }) {
  const { sourceSlug, targetSlug, beforeTypeCode, afterTypeCode } = relation;
  const retiring = beforeTypeCode !== null && beforeTypeCode === afterTypeCode;
  const path = <span className="proposal-diff-relation-path"><strong>{sourceSlug}</strong> → <strong>{targetSlug}</strong></span>;

  if (retiring) {
    return (
      <div className="proposal-diff-relation is-retiring">
        <span className="proposal-diff-relation-row">
          <RelationWire style={styleFor(styles, beforeTypeCode)} />
          {path}
          <span className="proposal-diff-relation-flag">{en ? "retired" : "se retira"}</span>
        </span>
      </div>
    );
  }

  return (
    <div className="proposal-diff-relation">
      {beforeTypeCode !== null && (
        <span className="proposal-diff-relation-row">
          <span className="proposal-diff-relation-tag">{en ? "Before" : "Antes"}</span>
          <RelationWire style={styleFor(styles, beforeTypeCode)} />
          {path}
        </span>
      )}
      {afterTypeCode !== null && (
        <span className="proposal-diff-relation-row">
          <span className="proposal-diff-relation-tag">{en ? "After" : "Después"}</span>
          <RelationWire style={styleFor(styles, afterTypeCode)} />
          {path}
        </span>
      )}
    </div>
  );
}

export function ProposalDiff({ proposal, styles = new Map() }: { proposal: Proposal; styles?: RelationStyleMap }) {
  const { locale } = useI18n(); const en = locale === "en";
  return (
    <section className="section proposal-diff">
      <div className="proposal-diff-heading">
        <h2 className="section-heading">{en ? "Proposed changes" : "Cambios propuestos"}</h2>
        <span>{proposal.diff.summary}</span>
      </div>
      {proposal.diff.changes.length === 0 ? <p className="empty">{en ? "There are no effective differences." : "No hay diferencias efectivas."}</p> : (
        <div className="proposal-diff-list">
          {proposal.diff.changes.map((entry) => (
            <article className="proposal-diff-change" key={entry.field}>
              <h3><span className="proposal-diff-file-icon" aria-hidden="true">▤</span>{entry.label}</h3>
              {entry.relation !== undefined && <RelationDiffSummary relation={entry.relation} styles={styles} en={en} />}
              <DiffPair before={entry.before} after={entry.after} en={en} />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
