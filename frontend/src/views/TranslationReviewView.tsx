import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import type { TranslationReviewItem } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { useI18n } from "../i18n.js";
import { hrefFor } from "../router.js";

export function TranslationReviewView() {
  const { locale } = useI18n();
  const en = locale === "en";
  const [items, setItems] = useState<TranslationReviewItem[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [approving, setApproving] = useState<string | null>(null);
  useEffect(() => { api.translationsNeedingReview().then((result) => setItems(result.items)).catch(setError); }, []);
  const approve = async (slug: string) => {
    setApproving(slug);
    setError(null);
    try {
      await api.approveConceptTranslation(slug, "en");
      setItems((current) => current?.filter((item) => item.slug !== slug) ?? []);
    } catch (cause) {
      setError(cause);
    } finally {
      setApproving(null);
    }
  };
  if (error !== null) return <ErrorNotice title={en ? "Could not load translations" : "No se pudieron cargar las traducciones"} cause={error} />;
  if (items === null) return <p className="loading">{en ? "Loading translations…" : "Cargando traducciones…"}</p>;
  return <section className="user-admin translation-review-page">
    <div className="page-heading"><div><span className="eyebrow">{en ? "Editorial review" : "Revisión editorial"}</span><h1>{en ? "Translations needing review" : "Traducciones que necesitan revisión"}</h1><p>{en ? "Review withheld machine translations and approve them for publication." : "Revisa las traducciones automáticas retenidas y apruébalas para publicarlas."}</p></div><strong>{items.length}</strong></div>
    {items.length === 0 ? <p className="empty">{en ? "There are no translations awaiting review." : "No hay traducciones pendientes de revisión."}</p> :
      <div className="audit-table-wrap"><table className="audit-table"><thead><tr><th>{en ? "Spanish article" : "Artículo en español"}</th><th>{en ? "English name" : "Nombre inglés"}</th><th>{en ? "Findings" : "Hallazgos"}</th><th /></tr></thead><tbody>{items.map((item) => {
        const articleHref = hrefFor({ view: "article", slug: item.slug });
        return <tr key={item.slug}><td><a href={articleHref}><strong>{item.sourceName}</strong></a><br /><a href={articleHref}><code>/{item.slug}</code></a></td><td><a href={articleHref}>{item.name}</a></td><td>{item.qualityFlags.length === 0 ? "—" : item.qualityFlags.join(", ")}</td><td><div className="table-actions"><a className="button secondary" href={articleHref}>{en ? "Inspect" : "Inspeccionar"}</a><button className="button" type="button" disabled={approving !== null} onClick={() => void approve(item.slug)}>{approving === item.slug ? (en ? "Approving…" : "Aprobando…") : (en ? "Approve and publish" : "Aprobar y publicar")}</button></div></td></tr>;
      })}</tbody></table></div>}
  </section>;
}
