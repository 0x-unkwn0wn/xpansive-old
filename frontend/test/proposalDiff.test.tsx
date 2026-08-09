import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProposalDiff } from "../src/components/ProposalDiff.js";
import type { Proposal } from "../src/api/types.js";
import { I18nProvider } from "../src/i18n.js";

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
});
