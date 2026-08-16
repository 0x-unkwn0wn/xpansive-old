/**
 * Alta de dominios y del vocabulario de clasificacion.
 *
 * Es la unica pantalla que crea algo **sin pasar por el flujo de propuestas**, y
 * no es una excepcion escondida: ni un dominio ni una clasificacion afirman nada
 * sobre el mundo — son el continente y la etiqueta. Por eso viven aqui, junto a
 * las cuentas, y no en "Propuestas".
 *
 * **Que cambio con la 0014.** Las dos mitades siguen juntas, pero ya no por la
 * misma razon. Antes un dominio nuevo nacia a medias: no podia publicar nada
 * hasta declararse clasificaciones propias, asi que separarlas habria dejado al
 * admin con un dominio inutil sin decirle por que. Ahora un dominio nace
 * completo, porque el catalogo y el vocabulario son de todos; lo que las mantiene
 * en la misma pantalla es que las dos son la misma clase de trabajo — declarar la
 * estructura sobre la que otros escriben.
 */
import { useEffect, useState } from "react";
import { api, describeError } from "../api/client.js";
import type { ConceptKind, Domain, KnowledgeSpace } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { hrefFor } from "../router.js";
import { useI18n } from "../i18n.js";
import { RelationTypeAdmin } from "../components/RelationTypeAdmin.js";

interface Props {
  /**
   * Avisa a la cabecera de que la lista cambio. Sin esto, el selector de rutas
   * se queda con la lista que pidio al arrancar y un dominio recien creado no
   * aparece ahi hasta recargar la pagina — que es justo la comprobacion que uno
   * quiere hacer despues de crearlo.
   */
  onDomainsChanged: () => void;
}

export function DomainAdminView({ onDomainsChanged }: Props) {
  const { locale } = useI18n();
  const en = locale === "en";
  const heading = locale === "en" ? {
    admin: "Administration", title: "Spaces and areas", description: "A space contains an independent catalog of concepts. Its areas share that catalog and organize learning paths.",
    summary: "Area summary", area: "area", areas: "areas", createSpace: "Create a knowledge space", createArea: "Create an area", classifications: "Classifications",
  } : {
    admin: "Administración", title: "Espacios y áreas", description: "Un espacio contiene un catálogo independiente de conceptos. Sus áreas comparten ese catálogo y organizan rutas de aprendizaje.",
    summary: "Resumen de áreas", area: "área", areas: "áreas", createSpace: "Crear un espacio de conocimiento", createArea: "Crear un área", classifications: "Clasificaciones",
  };
  const [domains, setDomains] = useState<Domain[] | null>(null);
  const [spaces, setSpaces] = useState<KnowledgeSpace[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [spaceCode, setSpaceCode] = useState("");
  const [spaceName, setSpaceName] = useState("");
  const [spaceDescription, setSpaceDescription] = useState("");
  const [selectedSpace, setSelectedSpace] = useState("computer-science");

  const [kinds, setKinds] = useState<ConceptKind[] | null>(null);
  const [kindsError, setKindsError] = useState<unknown>(null);
  const [kindCode, setKindCode] = useState("");
  const [kindLabel, setKindLabel] = useState("");
  const [declaring, setDeclaring] = useState(false);
  const [kindError, setKindError] = useState<string | null>(null);

  useEffect(() => {
    api.domains().then(setDomains).catch(setLoadError);
    api.knowledgeSpaces().then(setSpaces).catch(setLoadError);
    // Una sola lista, y no una por dominio: ya no hay clasificaciones que
    // pertenezcan a uno.
    api.conceptKinds().then(setKinds).catch(setKindsError);
  }, []);

  async function createSpace(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setCreating(true); setCreateError(null); setMessage(null);
    try {
      const created = await api.createKnowledgeSpace({ code: spaceCode.trim(), name: spaceName.trim(), description: spaceDescription.trim() });
      setSpaces((current) => [...(current ?? []), created].sort((a, b) => a.name.localeCompare(b.name)));
      setSelectedSpace(created.code); setSpaceCode(""); setSpaceName(""); setSpaceDescription("");
      setMessage(en ? `Space “${created.name}” created. You can now add areas.` : `Espacio «${created.name}» creado. Ya puedes añadirle áreas.`);
    } catch (cause) { setCreateError(describeError(cause)); } finally { setCreating(false); }
  }

  async function createDomain(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setCreating(true);
    setCreateError(null);
    setMessage(null);
    try {
      const created = await api.createDomain({
        code: code.trim(),
        name: name.trim(),
        description: description.trim(),
        knowledgeSpace: selectedSpace,
      });
      setDomains((current) =>
        [...(current ?? []), created].sort((a, b) => a.code.localeCompare(b.code)),
      );
      setCode("");
      setName("");
      setDescription("");
      onDomainsChanged();
      setMessage(en ? `Area “${created.name}” created. It can publish paths using any concept in the catalog.` : `Área «${created.name}» creada. Ya puede publicar rutas apoyadas en cualquier concepto del catálogo: no hay nada más que declararle.`);
    } catch (cause) {
      setCreateError(describeError(cause));
    } finally {
      setCreating(false);
    }
  }

  async function declareKind(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setDeclaring(true);
    setKindError(null);
    setMessage(null);
    try {
      const created = await api.createConceptKind({
        code: kindCode.trim(),
        label: kindLabel.trim(),
      });
      setKinds((current) =>
        [...(current ?? []), created].sort((a, b) => a.code.localeCompare(b.code)),
      );
      setKindCode("");
      setKindLabel("");
      setMessage(en ? `Classification “${created.label}” declared for the entire catalog.` : `Clasificación «${created.label}» declarada. La ve todo el catálogo.`);
    } catch (cause) {
      setKindError(describeError(cause));
    } finally {
      setDeclaring(false);
    }
  }

  if (loadError !== null) {
    return <ErrorNotice title={en ? "Could not load areas" : "No se pudieron cargar las áreas"} cause={loadError} />;
  }
  if (domains === null || spaces === null) return <p className="loading">{en ? "Loading structure…" : "Cargando estructura…"}</p>;

  return (
    <section className="user-admin">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{heading.admin}</span>
          <h1>{heading.title}</h1>
          <p>{heading.description}</p>
        </div>
        <div className="user-stats" aria-label={heading.summary}>
          <span>
            <strong>{domains.length}</strong> {domains.length === 1 ? heading.area : heading.areas}
          </span>
        </div>
      </div>

      {message !== null && (
        <p className="form-message is-success" role="status">
          {message}
        </p>
      )}

      <h2 className="admin-section-title">{heading.createSpace}</h2>
      <form className="admin-form" onSubmit={(event) => void createSpace(event)}>
        <label className="field"><span className="field-label">{en ? "Code" : "Código"}</span><input value={spaceCode} onChange={(e) => setSpaceCode(e.target.value)} placeholder="engineering" required /></label>
        <label className="field"><span className="field-label">{en ? "Name" : "Nombre"}</span><input value={spaceName} onChange={(e) => setSpaceName(e.target.value)} placeholder="Engineering" required /></label>
        <label className="field"><span className="field-label">{en ? "Description" : "Descripción"}</span><textarea value={spaceDescription} onChange={(e) => setSpaceDescription(e.target.value)} maxLength={500} rows={3} /></label>
        <button type="submit" className="button is-primary" disabled={creating}>{creating ? (en ? "Creating…" : "Creando…") : (en ? "Create space" : "Crear espacio")}</button>
      </form>

      <h2 className="admin-section-title">{heading.createArea}</h2>
      <form className="admin-form" onSubmit={(event) => void createDomain(event)}>
        <label className="field"><span className="field-label">{en ? "Space" : "Espacio"}</span><select value={selectedSpace} onChange={(e) => setSelectedSpace(e.target.value)}>{spaces.map((space) => <option key={space.id} value={space.code}>{space.name}</option>)}</select></label>
        <label className="field">
          <span className="field-label">{en ? "Code" : "Código"}</span>
          <input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="sec"
            required
          />
          <span className="field-hint">
            {en ? "Lowercase letters and hyphens. This becomes the public URL for its paths " : "Minúsculas y guiones. Es la URL pública de sus rutas "}
            (<code>/sec/rutas/analisis-de-trafico</code>), {en ? "so it cannot be changed later." : "así que no se puede cambiar después."}
          </span>
        </label>
        <label className="field">
          <span className="field-label">{en ? "Name" : "Nombre"}</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ciberseguridad"
            required
          />
        </label>
        <label className="field">
          <span className="field-label">{en ? "Description" : "Descripción"}</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder={en ? "What learning paths this area offers" : "Qué recorridos ofrece esta área"}
          />
          <span className="field-hint">{description.length}/500 {en ? "characters" : "caracteres"}</span>
        </label>
        <button type="submit" className="button is-primary" disabled={creating}>
          {creating ? (en ? "Creating…" : "Creando…") : (en ? "Create area" : "Crear área")}
        </button>
        {createError !== null && (
          <p className="form-message is-error" role="alert">
            {createError}
          </p>
        )}
      </form>

      <table className="admin-table">
        <thead>
          <tr>
            <th scope="col">{en ? "Code" : "Código"}</th>
            <th scope="col">{en ? "Name" : "Nombre"}</th>
            <th scope="col">{en ? "Space" : "Espacio"}</th>
            <th scope="col">{en ? "Usage" : "Uso"}</th>
            <th scope="col">{en ? "Description" : "Descripción"}</th>
            <th scope="col" className="is-actions">
              <span className="visually-hidden">{en ? "Actions" : "Acciones"}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {domains.map((item) => (
            <AreaRow
              key={item.id}
              area={item}
              en={en}
              onUpdated={(updated) => {
                setDomains((current) =>
                  current?.map((candidate) =>
                    candidate.id === updated.id ? updated : candidate,
                  ) ?? [],
                );
                onDomainsChanged();
              }}
            />
          ))}
        </tbody>
      </table>

      <RelationTypeAdmin spaces={spaces} en={en} />

      <h2 className="admin-section-title">{heading.classifications}</h2>
      <p className="section-note">
        {en
          ? "A concept cannot be published without a classification. Classifications are shared across the catalog: declaring one here expands the vocabulary available to every concept because concepts are shared between all areas."
          : "Un concepto no se puede publicar sin clasificación. Son únicas para todo el catálogo: declarar una aquí amplía el vocabulario que ve cualquier concepto, porque los conceptos se comparten entre todas las áreas."}
      </p>

      {kindsError !== null ? (
        <ErrorNotice title={en ? "Could not load classifications" : "No se pudieron cargar las clasificaciones"} cause={kindsError} />
      ) : kinds === null ? (
        <p className="loading">{en ? "Loading classifications…" : "Cargando clasificaciones…"}</p>
      ) : (
        <>
          <form className="admin-form" onSubmit={(event) => void declareKind(event)}>
            <label className="field">
              <span className="field-label">{en ? "Code" : "Código"}</span>
              <input
                value={kindCode}
                onChange={(event) => setKindCode(event.target.value)}
                placeholder="vulnerability"
                required
              />
              <span className="field-hint">
                {en ? "Lowercase letters and underscores, such as " : "Minúsculas y guion bajo, como "}<code>abstract_concept</code>.
              </span>
            </label>
            <label className="field">
              <span className="field-label">{en ? "Label" : "Etiqueta"}</span>
              <input
                value={kindLabel}
                onChange={(event) => setKindLabel(event.target.value)}
                placeholder="Vulnerabilidad"
                required
              />
            </label>
            <button type="submit" className="button is-primary" disabled={declaring}>
              {declaring ? (en ? "Declaring…" : "Declarando…") : (en ? "Declare classification" : "Declarar clasificación")}
            </button>
            {kindError !== null && (
              <p className="form-message is-error" role="alert">
                {kindError}
              </p>
            )}
          </form>

          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">{en ? "Code" : "Código"}</th>
                <th scope="col">{en ? "Label" : "Etiqueta"}</th>
              </tr>
            </thead>
            <tbody>
              {kinds.map((kind) => (
                <tr key={kind.id}>
                  <td>
                    <code>{kind.code}</code>
                  </td>
                  <td>{kind.label}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </section>
  );
}

function AreaRow({ area, en, onUpdated }: { area: Domain; en: boolean; onUpdated: (area: Domain) => void }) {
  const [description, setDescription] = useState(area.description);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save(): Promise<void> {
    setSaving(true);
    setError(null);
    try {
      const updated = await api.updateDomain(area.code, { description: description.trim() });
      onUpdated({ ...area, ...updated });
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr>
      <td><code>{area.code}</code></td>
      <td>{area.name}</td>
      <td>{area.knowledgeSpace.name}</td>
      <td className="area-metrics">
        <span>{area.publishedRouteCount} {en ? "published" : "publicadas"}</span>
        <span>{area.draftRouteCount} {en ? "drafts" : "borradores"}</span>
        <span>{area.conceptCount} {en ? "concepts" : "conceptos"}</span>
        {area.lastUpdatedAt !== null && (
          <span>{en ? "Updated" : "Actualizada"} {new Date(area.lastUpdatedAt).toLocaleDateString(en ? "en" : "es")}</span>
        )}
      </td>
      <td>
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={500}
          rows={3}
          aria-label={en ? `Description of ${area.name}` : `Descripción de ${area.name}`}
        />
        {error !== null && <span className="form-message is-error">{error}</span>}
      </td>
      <td className="is-actions">
        <span className="admin-row-actions">
          <button
            type="button"
            className="connection-action"
            disabled={saving || description.trim() === area.description}
            onClick={() => void save()}
          >
            {saving ? (en ? "Saving…" : "Guardando…") : (en ? "Save" : "Guardar")}
          </button>
          <a className="connection-action" href={hrefFor({ view: "routes", domain: area.code })}>
            {en ? "View paths" : "Ver rutas"}
          </a>
        </span>
      </td>
    </tr>
  );
}
