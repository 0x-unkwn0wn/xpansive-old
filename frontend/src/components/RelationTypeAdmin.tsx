import { useCallback, useEffect, useState } from "react";
import { api, describeError, type RelationTypeMutation } from "../api/client.js";
import type { KnowledgeSpace, RelationType } from "../api/types.js";

const blank: RelationTypeMutation & { code: string } = {
  code: "", label: "", description: "", inverseCode: null, isSymmetric: false,
  isTransitive: false, allowCycles: true, cardinality: "many-to-many", group: "other",
  direction: "neutral", weight: 0.5, inDependencies: false, inLearning: false,
  inSimilarity: true, displayPriority: 50, active: true,
};

function fromType(type: RelationType): RelationTypeMutation & { code: string } {
  return { ...blank, ...type, inverseCode: type.inverseCode ?? null, description: type.description ?? "", active: type.active ?? true };
}

export function RelationTypeAdmin({ spaces, en }: { spaces: KnowledgeSpace[]; en: boolean }) {
  const [space, setSpace] = useState(spaces[0]?.code ?? "computer-science");
  const [items, setItems] = useState<RelationType[]>([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(() => api.relationTypes(space, true).then(setItems).catch((cause) => setError(describeError(cause))), [space]);
  useEffect(() => { void reload(); setEditing(null); setForm(blank); }, [reload]);

  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(null);
    try {
      const { code, ...payload } = form;
      const saved = editing === null
        ? await api.createRelationType(space, { code, ...payload })
        : await api.updateRelationType(space, editing, payload);
      setItems((current) => [...current.filter((item) => item.code !== saved.code), saved]
        .sort((a, b) => a.displayPriority - b.displayPriority || a.code.localeCompare(b.code)));
      setEditing(null); setForm(blank);
    } catch (cause) { setError(describeError(cause)); } finally { setBusy(false); }
  }

  async function change(type: RelationType, patch: Partial<RelationTypeMutation>) {
    setBusy(true); setError(null);
    try {
      const { code: _code, ...payload } = fromType(type);
      const saved = await api.updateRelationType(space, type.code, { ...payload, ...patch });
      await reload();
      if (editing === type.code) setForm(fromType(saved));
    } catch (cause) { setError(describeError(cause)); } finally { setBusy(false); }
  }

  return <section aria-labelledby="relation-ontology-title">
    <h2 id="relation-ontology-title" className="admin-section-title">{en ? "Relationship ontology" : "Ontología de relaciones"}</h2>
    <p className="section-note">{en ? "Each space owns its vocabulary. Order controls legends and selectors; inactive types remain readable in historical content." : "Cada espacio posee su vocabulario. El orden controla leyendas y selectores; los tipos inactivos siguen siendo legibles en contenido histórico."}</p>
    <label className="field"><span className="field-label">{en ? "Space" : "Espacio"}</span><select value={space} onChange={(e) => setSpace(e.target.value)}>{spaces.map((item) => <option key={item.id} value={item.code}>{item.name}</option>)}</select></label>
    {error && <p className="form-message is-error">{error}</p>}
    <table className="admin-table"><thead><tr><th>{en ? "Order" : "Orden"}</th><th>{en ? "Code" : "Código"}</th><th>{en ? "Label" : "Etiqueta"}</th><th>{en ? "Category" : "Categoría"}</th><th>{en ? "State" : "Estado"}</th><th><span className="visually-hidden">{en ? "Actions" : "Acciones"}</span></th></tr></thead>
      <tbody>{items.map((type, index) => <tr key={type.id}>
        <td><button type="button" className="connection-action" disabled={busy || index === 0} onClick={() => void change(type, { displayPriority: Math.max(1, (items[index - 1]?.displayPriority ?? 1) - 1) })}>↑</button> <button type="button" className="connection-action" disabled={busy || index === items.length - 1} onClick={() => void change(type, { displayPriority: (items[index + 1]?.displayPriority ?? type.displayPriority) + 1 })}>↓</button></td>
        <td><code>{type.code}</code></td><td>{type.label}</td><td><code>{type.group}</code></td><td>{type.active === false ? (en ? "Inactive" : "Inactivo") : (en ? "Active" : "Activo")}</td>
        <td className="is-actions"><button type="button" className="connection-action" onClick={() => { setEditing(type.code); setForm(fromType(type)); }}>{en ? "Edit" : "Editar"}</button> <button type="button" className="connection-action" disabled={busy} onClick={() => void change(type, { active: type.active === false })}>{type.active === false ? (en ? "Activate" : "Activar") : (en ? "Deactivate" : "Desactivar")}</button></td>
      </tr>)}</tbody></table>
    <form className="admin-form" onSubmit={(event) => void save(event)}>
      <h3>{editing === null ? (en ? "Create relationship type" : "Crear tipo de relación") : (en ? `Edit ${editing}` : `Editar ${editing}`)}</h3>
      <label className="field"><span className="field-label">{en ? "Code" : "Código"}</span><input value={form.code} disabled={editing !== null} required pattern="[a-z0-9_]+" onChange={(e) => setForm({ ...form, code: e.target.value })} /></label>
      <label className="field"><span className="field-label">{en ? "Label" : "Etiqueta"}</span><input value={form.label} required onChange={(e) => setForm({ ...form, label: e.target.value })} /></label>
      <label className="field"><span className="field-label">{en ? "Description" : "Descripción"}</span><textarea value={form.description} maxLength={1000} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
      <label className="field"><span className="field-label">{en ? "Category" : "Categoría"}</span><input value={form.group} required pattern="[a-z0-9_-]+" onChange={(e) => setForm({ ...form, group: e.target.value })} /></label>
      <label className="field"><span className="field-label">{en ? "Inverse" : "Inversa"}</span><select value={form.inverseCode ?? ""} onChange={(e) => setForm({ ...form, inverseCode: e.target.value || null })}><option value="">—</option>{items.filter((item) => item.code !== editing).map((item) => <option key={item.id} value={item.code}>{item.label} ({item.code})</option>)}</select></label>
      <label className="field"><span className="field-label">{en ? "Direction" : "Dirección"}</span><select value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value as RelationTypeMutation["direction"] })}>{["neutral", "forward", "backward", "peer"].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="field"><span className="field-label">{en ? "Cardinality" : "Cardinalidad"}</span><select value={form.cardinality} onChange={(e) => setForm({ ...form, cardinality: e.target.value as RelationTypeMutation["cardinality"] })}>{["many-to-many", "one-to-many", "one-to-one"].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="field"><span className="field-label">{en ? "Visual priority" : "Prioridad visual"}</span><input type="number" min={1} value={form.displayPriority} onChange={(e) => setForm({ ...form, displayPriority: Number(e.target.value) })} /></label>
      <label className="field"><span className="field-label">{en ? "Traversal weight" : "Peso de recorrido"}</span><input type="number" min="0.05" max="1" step="0.05" value={form.weight} onChange={(e) => setForm({ ...form, weight: Number(e.target.value) })} /></label>
      <div className="checkbox-grid">{(["isSymmetric", "isTransitive", "allowCycles", "inDependencies", "inLearning", "inSimilarity", "active"] as const).map((key) => <label key={key}><input type="checkbox" checked={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.checked, ...(key === "isSymmetric" && e.target.checked ? { inverseCode: null, direction: "peer" as const } : {}) })} /> {key}</label>)}</div>
      <div className="form-actions"><button className="button is-primary" disabled={busy}>{busy ? (en ? "Saving…" : "Guardando…") : (en ? "Save type" : "Guardar tipo")}</button>{editing !== null && <button type="button" className="button" onClick={() => { setEditing(null); setForm(blank); }}>{en ? "Cancel" : "Cancelar"}</button>}</div>
    </form>
  </section>;
}
