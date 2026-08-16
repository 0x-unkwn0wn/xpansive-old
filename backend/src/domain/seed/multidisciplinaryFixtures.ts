/**
 * Development stress fixtures. They are deliberately data-only: adding a new
 * discipline means adding another definition, not changing engine logic.
 */
export interface DisciplineFixture {
  space: { code: string; name: string };
  areas: readonly string[];
  relationTypes: readonly { code: string; category: string; symmetric?: boolean }[];
  concepts: readonly string[];
}

export const multidisciplinaryFixtures: readonly DisciplineFixture[] = [
  {
    space: { code: "mathematics", name: "Matemáticas" },
    areas: ["algebra", "analysis", "geometry"],
    relationTypes: [
      { code: "generalizes", category: "hierarchical" },
      { code: "implies", category: "dependency" },
      { code: "depends_on", category: "dependency" },
      { code: "special_case_of", category: "hierarchical" },
      { code: "equivalent_to", category: "comparative", symmetric: true },
    ],
    concepts: ["set", "function", "relation", "group", "ring", "field", "limit", "derivative", "integral", "vector-space", "matrix", "theorem"],
  },
  {
    space: { code: "history", name: "Historia" },
    areas: ["political-history", "social-history", "economic-history"],
    relationTypes: [
      { code: "precedes", category: "temporal" },
      { code: "influences", category: "causal" },
      { code: "causes", category: "causal" },
      { code: "reaction_to", category: "associative" },
      { code: "occurs_during", category: "temporal" },
    ],
    concepts: ["renaissance", "printing-press", "reformation", "enlightenment", "industrial-revolution", "french-revolution", "nationalism", "imperialism", "world-war-one", "world-war-two", "cold-war", "decolonization"],
  },
  {
    space: { code: "biology", name: "Biología" },
    areas: ["cell-biology", "genetics", "ecology"],
    relationTypes: [
      { code: "regulates", category: "causal" },
      { code: "inhibits", category: "causal" },
      { code: "encodes", category: "structural" },
      { code: "produces", category: "causal" },
      { code: "part_of", category: "structural" },
    ],
    concepts: ["cell", "membrane", "nucleus", "dna", "gene", "rna", "protein", "enzyme", "metabolism", "photosynthesis", "organism", "ecosystem"],
  },
  {
    space: { code: "philosophy", name: "Filosofía" },
    areas: ["epistemology", "ethics", "metaphysics"],
    relationTypes: [
      { code: "influences", category: "associative" },
      { code: "opposes", category: "comparative", symmetric: true },
      { code: "supports", category: "dependency" },
      { code: "refutes", category: "comparative" },
      { code: "school_of", category: "hierarchical" },
    ],
    concepts: ["rationalism", "empiricism", "skepticism", "idealism", "materialism", "utilitarianism", "deontology", "virtue-ethics", "existentialism", "phenomenology", "valid-argument", "free-will"],
  },
] as const;
