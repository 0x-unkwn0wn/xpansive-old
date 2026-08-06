import { useEffect, useState } from "react";
import { api } from "../api/client.js";
import type { AdminAuditEntry, SystemStatus } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { useI18n } from "../i18n.js";

function duration(seconds: number): string {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [days > 0 ? `${days} d` : "", hours > 0 ? `${hours} h` : "", `${minutes} min`].filter(Boolean).join(" ");
}

function date(value: string | null): string {
  return value === null ? "No disponible" : new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
}

const ACTION_LABEL: Record<string, string> = {
  view_system_status: "Consultó el estado del sistema",
  admin_login: "Inició sesión",
  admin_logout: "Cerró sesión",
  change_own_password: "Cambió su contraseña",
  create_user: "Creó un usuario",
  update_user: "Modificó un usuario",
  create_knowledge_space: "Creó un espacio",
  create_domain: "Creó un área",
  update_domain: "Modificó un área",
};

export function SystemStatusView() {
  const { locale } = useI18n();
  const heading = locale === "en" ? { admin: "Administration", title: "System status", description: "Operational health and a summary of the current deployment.", operational: "Operational", services: "Services", deployment: "Deployment", database: "Database", metrics: "Metrics", audit: "Recent administrative access", auditDescription: "Access and sensitive changes, with anonymized IP addresses." } : { admin: "Administración", title: "Estado del sistema", description: "Salud operativa y resumen del despliegue actual.", operational: "Operativo", services: "Servicios", deployment: "Despliegue", database: "Base de datos", metrics: "Métricas", audit: "Últimos accesos administrativos", auditDescription: "Accesos y cambios sensibles, con IP anonimizada." };
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [audit, setAudit] = useState<{ items: AdminAuditEntry[]; total: number } | null>(null);
  const [offset, setOffset] = useState(0);
  const pageSize = 15;
  useEffect(() => { api.systemStatus().then(setStatus).catch(setError); }, []);
  useEffect(() => {
    if (status !== null) api.adminAuditLog(pageSize, offset).then(setAudit).catch(setError);
  }, [offset, status]);
  if (error !== null) return <ErrorNotice title="No se pudo consultar el estado del sistema" cause={error} />;
  if (status === null) return <p className="loading">Comprobando el sistema…</p>;
  const metrics = [
    ["Espacios", status.metrics.spaces], ["Áreas", status.metrics.areas], ["Conceptos", status.metrics.concepts],
    ["Relaciones", status.metrics.relations], ["Rutas", status.metrics.routes], ["Usuarios", status.metrics.users],
    ["Propuestas pendientes", status.metrics.pendingProposals],
  ] as const;
  return <section className="user-admin system-status-page">
    <div className="page-heading"><div><span className="eyebrow">{heading.admin}</span><h1>{heading.title}</h1><p>{heading.description}</p></div><span className="system-health is-ok"><i />{heading.operational}</span></div>
    <div className="system-status-grid">
      <article className="system-status-card"><h2>{heading.services}</h2><dl><div><dt>API</dt><dd className="status-ok">Operativa</dd></div><div><dt>PostgreSQL</dt><dd className="status-ok">Operativo · {status.database.latencyMs} ms</dd></div><div><dt>Uptime</dt><dd>{duration(status.api.uptimeSeconds)}</dd></div><div><dt>Inicio</dt><dd>{date(status.api.startedAt)}</dd></div></dl></article>
      <article className="system-status-card"><h2>{heading.deployment}</h2><dl><div><dt>Versión</dt><dd>{status.build.version}</dd></div><div><dt>Commit</dt><dd><code>{status.build.commit?.slice(0, 12) ?? "No disponible"}</code></dd></div><div><dt>Build</dt><dd>{date(status.build.builtAt)}</dd></div><div><dt>Node.js</dt><dd>{status.build.node}</dd></div></dl></article>
      <article className="system-status-card"><h2>{heading.database}</h2><dl><div><dt>Última migración</dt><dd><code>{status.migration?.filename ?? "No disponible"}</code></dd></div><div><dt>Aplicada</dt><dd>{date(status.migration?.appliedAt ?? null)}</dd></div><div><dt>Último evento</dt><dd>{status.lastGraphEvent === null ? "Sin eventos" : `#${status.lastGraphEvent.sequence} · ${date(status.lastGraphEvent.createdAt)}`}</dd></div></dl></article>
    </div>
    <h2 className="admin-section-title">{heading.metrics}</h2><div className="system-metrics">{metrics.map(([label, value]) => <article key={label}><strong>{value}</strong><span>{label}</span></article>)}</div>
    <div className="section-heading-row"><div><h2 className="admin-section-title">{heading.audit}</h2><p className="section-note">{heading.auditDescription}</p></div></div>
    {audit === null ? <p className="loading">Cargando auditoría…</p> : <>
      <div className="audit-table-wrap"><table className="audit-table"><thead><tr><th>Fecha</th><th>Administrador</th><th>Acción</th><th>Resultado</th><th>IP</th><th>Cliente</th><th>Request ID</th></tr></thead><tbody>{audit.items.map((entry) => <tr key={entry.id}><td>{date(entry.occurredAt)}</td><td>{entry.actor ?? "Anónimo"}</td><td>{ACTION_LABEL[entry.action] ?? entry.action}{entry.targetId === null ? "" : ` · ${entry.targetId}`}</td><td><span className={`audit-outcome is-${entry.outcome}`}>{entry.outcome === "success" ? "Correcto" : entry.outcome === "rejected" ? "Rechazado" : "Error"}</span></td><td><code>{entry.ipMasked}</code></td><td className="audit-client" title={entry.userAgent}>{entry.userAgent}</td><td><code>{entry.requestId.slice(0, 12)}</code></td></tr>)}</tbody></table></div>
      <div className="audit-pagination"><button className="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}>Anterior</button><span>{audit.total === 0 ? "Sin registros" : `${offset + 1}–${Math.min(offset + pageSize, audit.total)} de ${audit.total}`}</span><button className="button" disabled={offset + pageSize >= audit.total} onClick={() => setOffset(offset + pageSize)}>Siguiente</button></div>
    </>}
    <p className="section-note">Comprobado el {date(status.checkedAt)}. No se muestran secretos ni datos de infraestructura interna.</p>
  </section>;
}
