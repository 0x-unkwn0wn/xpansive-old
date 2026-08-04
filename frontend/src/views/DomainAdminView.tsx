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
import type { ConceptKind, Domain } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { hrefFor } from "../router.js";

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
  const [domains, setDomains] = useState<Domain[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [kinds, setKinds] = useState<ConceptKind[] | null>(null);
  const [kindsError, setKindsError] = useState<unknown>(null);
  const [kindCode, setKindCode] = useState("");
  const [kindLabel, setKindLabel] = useState("");
  const [declaring, setDeclaring] = useState(false);
  const [kindError, setKindError] = useState<string | null>(null);

  useEffect(() => {
    api.domains().then(setDomains).catch(setLoadError);
    // Una sola lista, y no una por dominio: ya no hay clasificaciones que
    // pertenezcan a uno.
    api.conceptKinds().then(setKinds).catch(setKindsError);
  }, []);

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
      });
      setDomains((current) =>
        [...(current ?? []), created].sort((a, b) => a.code.localeCompare(b.code)),
      );
      setCode("");
      setName("");
      setDescription("");
      onDomainsChanged();
      setMessage(
        `Área «${created.name}» creada. Ya puede publicar rutas apoyadas en ` +
          `cualquier concepto del catálogo: no hay nada más que declararle.`,
      );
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
      setMessage(
        `Clasificación «${created.label}» declarada. La ve todo el catálogo.`,
      );
    } catch (cause) {
      setKindError(describeError(cause));
    } finally {
      setDeclaring(false);
    }
  }

  if (loadError !== null) {
    return <ErrorNotice title="No se pudieron cargar las áreas" cause={loadError} />;
  }
  if (domains === null) return <p className="loading">Cargando áreas…</p>;

  return (
    <section className="user-admin">
      <div className="page-heading">
        <div>
          <span className="eyebrow">Administración</span>
          <h1>Áreas</h1>
          <p>
            Un área agrupa <strong>rutas de aprendizaje</strong>, no conceptos.
            Los conceptos son globales y los comparten todas las áreas que los
            estudien: crear un área abre un recorrido nuevo sobre el mismo
            catálogo, no un catálogo aparte.
          </p>
        </div>
        <div className="user-stats" aria-label="Resumen de áreas">
          <span>
            <strong>{domains.length}</strong> {domains.length === 1 ? "área" : "áreas"}
          </span>
        </div>
      </div>

      {message !== null && (
        <p className="form-message is-success" role="status">
          {message}
        </p>
      )}

      <h2 className="admin-section-title">Crear un área</h2>
      <form className="admin-form" onSubmit={(event) => void createDomain(event)}>
        <label className="field">
          <span className="field-label">Código</span>
          <input
            value={code}
            onChange={(event) => setCode(event.target.value)}
            placeholder="sec"
            required
          />
          <span className="field-hint">
            Minúsculas y guiones. Es la URL pública de sus rutas
            (<code>#/sec/rutas/analisis-de-trafico</code>), así que no se puede cambiar
            después.
          </span>
        </label>
        <label className="field">
          <span className="field-label">Nombre</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Ciberseguridad"
            required
          />
        </label>
        <label className="field">
          <span className="field-label">Descripción</span>
          <textarea
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            maxLength={500}
            rows={3}
            placeholder="Qué recorridos ofrece esta área"
          />
          <span className="field-hint">{description.length}/500 caracteres</span>
        </label>
        <button type="submit" className="button is-primary" disabled={creating}>
          {creating ? "Creando…" : "Crear área"}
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
            <th scope="col">Código</th>
            <th scope="col">Nombre</th>
            <th scope="col">Uso</th>
            <th scope="col">Descripción</th>
            <th scope="col" className="is-actions">
              <span className="visually-hidden">Acciones</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {domains.map((item) => (
            <AreaRow
              key={item.id}
              area={item}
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

      <h2 className="admin-section-title">Clasificaciones</h2>
      <p className="section-note">
        Un concepto no se puede publicar sin clasificación. Son únicas para todo el
        catálogo: declarar una aquí amplía el vocabulario que ve cualquier concepto,
        porque los conceptos se comparten entre todas las áreas.
      </p>

      {kindsError !== null ? (
        <ErrorNotice title="No se pudieron cargar las clasificaciones" cause={kindsError} />
      ) : kinds === null ? (
        <p className="loading">Cargando clasificaciones…</p>
      ) : (
        <>
          <form className="admin-form" onSubmit={(event) => void declareKind(event)}>
            <label className="field">
              <span className="field-label">Código</span>
              <input
                value={kindCode}
                onChange={(event) => setKindCode(event.target.value)}
                placeholder="vulnerability"
                required
              />
              <span className="field-hint">
                Minúsculas y guion bajo, como <code>abstract_concept</code>.
              </span>
            </label>
            <label className="field">
              <span className="field-label">Etiqueta</span>
              <input
                value={kindLabel}
                onChange={(event) => setKindLabel(event.target.value)}
                placeholder="Vulnerabilidad"
                required
              />
            </label>
            <button type="submit" className="button is-primary" disabled={declaring}>
              {declaring ? "Declarando…" : "Declarar clasificación"}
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
                <th scope="col">Código</th>
                <th scope="col">Etiqueta</th>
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

function AreaRow({ area, onUpdated }: { area: Domain; onUpdated: (area: Domain) => void }) {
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
      <td className="area-metrics">
        <span>{area.publishedRouteCount} publicadas</span>
        <span>{area.draftRouteCount} borradores</span>
        <span>{area.conceptCount} conceptos</span>
        {area.lastUpdatedAt !== null && (
          <span>Actualizada {new Date(area.lastUpdatedAt).toLocaleDateString("es")}</span>
        )}
      </td>
      <td>
        <textarea
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          maxLength={500}
          rows={3}
          aria-label={`Descripción de ${area.name}`}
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
            {saving ? "Guardando…" : "Guardar"}
          </button>
          <a className="connection-action" href={hrefFor({ view: "routes", domain: area.code })}>
            Ver rutas
          </a>
        </span>
      </td>
    </tr>
  );
}
