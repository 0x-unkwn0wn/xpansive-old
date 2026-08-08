import { describe, expect, it } from "vitest";
import { messages } from "../src/i18n.js";
import { catalogKeyDifferences } from "../src/i18nCatalog.js";

describe("UI i18n catalogs", () => {
  it("keeps every supported locale at key parity", () => {
    expect(catalogKeyDifferences(messages)).toEqual([]);
  });

  it("detects a key omitted from one locale", () => {
    expect(catalogKeyDifferences({ es: { save: "Guardar" }, en: {} })).toEqual(["en: save"]);
  });
});
