import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProposalDiff } from "../src/components/ProposalDiff.js";
import type { Proposal, RelationType } from "../src/api/types.js";
import { buildRelationStyles } from "../src/relationStyle.js";
import { I18nProvider } from "../src/i18n.js";

function type(overrides: Partial<RelationType> & { code: string }): RelationType {
  return {
    label: overrides.code,
    inverseCode: null,
    cardinality: "many-to-many",
    isSymmetric: false,
    isTransitive: false,
    allowCycles: false,
    ...overrides,
  } as RelationType;
}

const styles = buildRelationStyles([
  type({ code: "depends_on", allowCycles: false }),
  type({ code: "relates_to", isSymmetric: true, allowCycles: true }),
]);

describe("ProposalDiff", () => {
  it("renders interface chrome in English when English is selected", () => {
    window.localStorage.setItem("phoenix.locale", "en");
    const proposal = { diff: { summary: "One proposed change.", changes: [{
      field: "name", label: "Name", before: "Old", after: "New",
    }] } } as unknown as Proposal;

    render(<I18nProvider><ProposalDiff proposal={proposal} /></I18nProvider>);

    expect(screen.getByText("Proposed changes")).toBeInTheDocument();
    expect(screen.getByText("Before")).toBeInTheDocument();
    expect(screen.getByText("After")).toBeInTheDocument();
    window.localStorage.removeItem("phoenix.locale");
  });

  it("muestra antes y despues sin obligar a leer el payload", () => {
    const proposal = { diff: { summary: "Un cambio propuesto.", changes: [{
      field: "name", label: "Nombre", before: "TCP antiguo", after: "TCP",
    }] } } as unknown as Proposal;
    const { container } = render(<ProposalDiff proposal={proposal} />);
    expect(screen.getByText("Cambios propuestos")).toBeInTheDocument();
    expect(container.querySelector(".proposal-diff-before .proposal-diff-document")).toHaveTextContent("TCP antiguo");
    expect(container.querySelector(".proposal-diff-after .proposal-diff-document")).toHaveTextContent("TCP");
  });

  it("resalta solo las palabras que cambian en un documento", () => {
    const proposal = { diff: { summary: "Un cambio propuesto.", changes: [{
      field: "body",
      label: "Contenido",
      before: "TCP entrega los paquetes rapidamente y conserva el orden.",
      after: "TCP entrega los paquetes de forma fiable y conserva el orden.",
    }] } } as unknown as Proposal;

    const { container } = render(<ProposalDiff proposal={proposal} />);

    expect(container.querySelector("del")).toHaveTextContent("rapidamente");
    expect(container.querySelector("ins")).toHaveTextContent("de forma fiable");
    expect(container.querySelectorAll(".proposal-diff-context")).toHaveLength(4);
  });

  it("presenta listas con gutters de diff y conserva el contexto", () => {
    const proposal = { diff: { summary: "Un cambio propuesto.", changes: [{
      field: "blocks",
      label: "Bloques y conceptos",
      before: ["1. Transporte — tcp", "2. Aplicacion — http"],
      after: ["1. Transporte — tcp", "2. Seguridad — tls"],
    }] } } as unknown as Proposal;

    const { container } = render(<ProposalDiff proposal={proposal} />);

    expect(container.querySelectorAll(".proposal-diff-line.is-context")).toHaveLength(2);
    expect(container.querySelectorAll(".proposal-diff-line.is-changed")).toHaveLength(2);
    expect(container.querySelector(".proposal-diff-before .is-changed .proposal-diff-gutter")).toHaveTextContent("−");
    expect(container.querySelector(".proposal-diff-after .is-changed .proposal-diff-gutter")).toHaveTextContent("+");
  });

  it("una tilde dentro de un bloque no marca el documento entero", () => {
    const proposal = { diff: { summary: "Un cambio propuesto.", changes: [{
      field: "blocks",
      label: "Bloques y conceptos",
      before: ["1. Identificar contenido con hashes\nUna funcion hash resume contenido."],
      after: ["1. Identificar contenido con hashes\nUna función hash resume contenido."],
    }] } } as unknown as Proposal;

    const { container } = render(<ProposalDiff proposal={proposal} />);
    const removed = container.querySelector(".proposal-diff-before .proposal-diff-line del");
    const added = container.querySelector(".proposal-diff-after .proposal-diff-line ins");

    expect(removed).toHaveTextContent("funcion");
    expect(added).toHaveTextContent("función");
    expect(removed).not.toHaveTextContent("Identificar contenido");
    expect(added).not.toHaveTextContent("Identificar contenido");
  });

  it("sincroniza proporcionalmente el scroll horizontal de ambos lados", () => {
    const proposal = { diff: { summary: "Un cambio propuesto.", changes: [{
      field: "body", label: "Contenido", before: "texto anterior", after: "texto posterior",
    }] } } as unknown as Proposal;
    const { container } = render(<ProposalDiff proposal={proposal} />);
    const before = container.querySelector<HTMLElement>(".proposal-diff-before")!;
    const after = container.querySelector<HTMLElement>(".proposal-diff-after")!;
    Object.defineProperties(before, { scrollWidth: { value: 600 }, clientWidth: { value: 200 } });
    Object.defineProperties(after, { scrollWidth: { value: 1000 }, clientWidth: { value: 200 } });

    before.scrollLeft = 200;
    fireEvent.scroll(before);

    expect(after.scrollLeft).toBe(400);
  });

  it("dibuja el cable real de una relacion propuesta, no solo el texto", () => {
    const proposal = { diff: { summary: "Un cambio propuesto.", changes: [{
      field: "relation", label: "Relacion", before: null, after: "origen —depends_on→ destino",
      relation: { sourceSlug: "origen", targetSlug: "destino", beforeTypeCode: null, afterTypeCode: "depends_on" },
    }] } } as unknown as Proposal;

    const { container } = render(<ProposalDiff proposal={proposal} styles={styles} />);

    const summary = container.querySelector(".proposal-diff-relation");
    expect(summary).not.toBeNull();
    expect(summary!.querySelectorAll(".connection-wire")).toHaveLength(1);
    expect(summary).toHaveTextContent("origen");
    expect(summary).toHaveTextContent("destino");
    // El texto en crudo se queda debajo, para quien quiera el detalle.
    expect(container.querySelector(".proposal-diff-after .proposal-diff-document")).toHaveTextContent("origen —depends_on→ destino");
  });

  it("pinta un cable por estado cuando una relacion cambia de tipo", () => {
    const proposal = { diff: { summary: "Un cambio propuesto.", changes: [{
      field: "relationType", label: "Tipo de relacion", before: "depends_on", after: "relates_to",
      relation: { sourceSlug: "origen", targetSlug: "destino", beforeTypeCode: "depends_on", afterTypeCode: "relates_to" },
    }] } } as unknown as Proposal;

    const { container } = render(<ProposalDiff proposal={proposal} styles={styles} />);

    const rows = container.querySelectorAll(".proposal-diff-relation-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Antes");
    expect(rows[1]).toHaveTextContent("Después");
    expect(container.querySelectorAll(".proposal-diff-relation .connection-wire")).toHaveLength(2);
  });

  it("pinta un solo cable apagado cuando una relacion se retira, sin duplicarlo", () => {
    const proposal = { diff: { summary: "Un cambio propuesto.", changes: [{
      field: "status", label: "Estado", before: "published", after: "deprecated",
      relation: { sourceSlug: "origen", targetSlug: "destino", beforeTypeCode: "depends_on", afterTypeCode: "depends_on" },
    }] } } as unknown as Proposal;

    const { container } = render(<ProposalDiff proposal={proposal} styles={styles} />);

    const summary = container.querySelector(".proposal-diff-relation");
    expect(summary).toHaveClass("is-retiring");
    expect(summary!.querySelectorAll(".connection-wire")).toHaveLength(1);
    expect(summary).toHaveTextContent("se retira");
  });
});
