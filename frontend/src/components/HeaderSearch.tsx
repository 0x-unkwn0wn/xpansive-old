import { useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "../api/client.js";
import type { SearchResult } from "../api/types.js";
import { hrefFor, navigate } from "../router.js";
import { useI18n } from "../i18n.js";

export function HeaderSearch({ knowledgeSpace }: { knowledgeSpace: string }) {
  const { locale } = useI18n();
  const en = locale === "en";
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  const show = () => {
    setOpen(true);
  };

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      const editing = target instanceof Element && target.matches("input, textarea, select, [contenteditable='true']");
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        show();
      } else if (event.key === "/" && !editing && !event.ctrlKey && !event.metaKey && !event.altKey) {
        event.preventDefault();
        show();
      } else if (event.key === "Escape" && open) {
        setOpen(false);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (open && !rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  useEffect(() => {
    const needle = query.trim();
    if (!open || needle.length < 2) {
      setItems([]);
      setLoading(false);
      return;
    }
    let active = true;
    setItems([]);
    setLoading(true);
    const timer = window.setTimeout(() => {
      api.search(needle, { space: knowledgeSpace })
        .then((result) => { if (active) setItems(result.items.slice(0, 6)); })
        .catch(() => { if (active) setItems([]); })
        .finally(() => { if (active) setLoading(false); });
    }, 250);
    return () => { active = false; window.clearTimeout(timer); };
  }, [knowledgeSpace, open, query]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const needle = query.trim();
    if (needle === "") return;
    setOpen(false);
    navigate({ view: "search", q: needle });
  };

  return <div className={`header-search${open ? " is-open" : ""}`} ref={rootRef}>
    <button className="header-search-toggle" type="button" aria-label={en ? "Search knowledge" : "Buscar conocimiento"} aria-expanded={open} aria-controls="header-search-panel" onClick={() => open ? setOpen(false) : show()}>
      <span aria-hidden="true">⌕</span>
    </button>
    {open && <div className="header-search-panel" id="header-search-panel">
      <form role="search" onSubmit={submit}>
        <label className="sr-only" htmlFor="header-search-q">{en ? "Search knowledge" : "Buscar conocimiento"}</label>
        <input ref={inputRef} id="header-search-q" type="search" autoComplete="off" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={en ? "Search concepts…" : "Buscar conceptos…"} />
      </form>
      <div className="header-search-status" aria-live="polite">
        {loading && (en ? "Searching…" : "Buscando…")}
        {!loading && query.trim().length > 0 && query.trim().length < 2 && (en ? "Type at least 2 characters" : "Escribe al menos 2 caracteres")}
      </div>
      {!loading && items.length > 0 && <ul className="header-search-results">
        {items.map((item) => <li key={item.id}><a href={hrefFor({ view: "article", slug: item.slug })} onClick={() => setOpen(false)}><strong>{item.title}</strong>{item.summary && <span>{item.summary}</span>}</a></li>)}
        <li className="header-search-all"><button type="button" onClick={() => { setOpen(false); navigate({ view: "search", q: query.trim() }); }}>{en ? "See all results →" : "Ver todos los resultados →"}</button></li>
      </ul>}
      {!loading && query.trim().length >= 2 && items.length === 0 && <p className="header-search-empty">{en ? "No matching concepts" : "No hay conceptos coincidentes"}</p>}
      <p className="header-search-hint"><kbd>/</kbd> {en ? "to search · Esc to close" : "para buscar · Esc para cerrar"}</p>
    </div>}
  </div>;
}
