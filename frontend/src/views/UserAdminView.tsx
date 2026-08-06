import { useEffect, useRef, useState } from "react";
import { api, describeError } from "../api/client.js";
import type { UserAccount, UserRole } from "../api/types.js";
import { ErrorNotice } from "../components/ErrorNotice.js";
import { useI18n } from "../i18n.js";

const ROLE_LABEL: Record<UserRole, string> = {
  contributor: "Contributor",
  reviewer: "Reviewer",
  admin: "Admin",
};

function RoleSelect({ value, onChange, disabled = false }: {
  value: UserRole;
  onChange: (role: UserRole) => void;
  disabled?: boolean;
}) {
  return (
    <select value={value} disabled={disabled} onChange={(event) => onChange(event.target.value as UserRole)}>
      {Object.entries(ROLE_LABEL).map(([role, label]) => <option key={role} value={role}>{label}</option>)}
    </select>
  );
}

function PasswordModal({ user, activating, onClose, onSaved }: {
  user: UserAccount;
  activating: boolean;
  onClose: () => void;
  onSaved: (updated: UserAccount) => void;
}) {
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const firstField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstField.current?.focus();
    const closeOnEscape = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onClose, saving]);

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setError(null);
    if (password.length < 10) {
      setError("La contraseña debe tener al menos 10 caracteres.");
      return;
    }
    if (password !== confirmation) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setSaving(true);
    try {
      onSaved(await api.updateUser(user.id, { password, canSignIn: true }));
    } catch (cause) {
      setError(describeError(cause));
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !saving) onClose();
    }}>
      <section className="password-modal" role="dialog" aria-modal="true" aria-labelledby="password-modal-title">
        <div className="password-modal-heading">
          <div>
            <span className="eyebrow">{activating ? "Activar acceso" : "Credenciales"}</span>
            <h2 id="password-modal-title">{activating ? "Asignar contraseña" : "Restablecer contraseña"}</h2>
          </div>
          <button type="button" className="modal-close" aria-label="Cerrar" onClick={onClose} disabled={saving}>×</button>
        </div>
        <p className="password-modal-user">Cuenta <strong>{user.username}</strong><span>{user.email}</span></p>
        <form onSubmit={(event) => void submit(event)}>
          <label className="field">
            <span className="field-label">Nueva contraseña</span>
            <input ref={firstField} type="password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={10} autoComplete="new-password" required />
            <span className="field-hint">Mínimo 10 caracteres.</span>
          </label>
          <label className="field">
            <span className="field-label">Confirmar contraseña</span>
            <input type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} minLength={10} autoComplete="new-password" required />
          </label>
          {error !== null && <p className="password-modal-error" role="alert">{error}</p>}
          <div className="password-modal-actions">
            <button type="button" className="button is-quiet" onClick={onClose} disabled={saving}>Cancelar</button>
            <button type="submit" className="button is-primary" disabled={saving}>{saving ? "Guardando…" : activating ? "Activar cuenta" : "Cambiar contraseña"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

export function UserAdminView({ actingUserId }: { actingUserId: string }) {
  const { locale } = useI18n();
  const heading = locale === "en" ? {
    admin: "Administration", title: "Users", description: "Manage who can sign in and what permissions they have.", summary: "Account summary",
    accounts: "accounts", active: "active", archived: "archived", directory: "Directory", existing: "Existing accounts",
    newAccount: "New account", grant: "Grant access", grantDescription: "The person can sign in immediately using the initial password.",
  } : {
    admin: "Administración", title: "Usuarios", description: "Gestiona quién puede entrar y qué permisos tiene.", summary: "Resumen de cuentas",
    accounts: "cuentas", active: "activas", archived: "archivadas", directory: "Directorio", existing: "Cuentas existentes",
    newAccount: "Nueva cuenta", grant: "Dar acceso", grantDescription: "La persona podrá iniciar sesión inmediatamente con la contraseña inicial.",
  };
  const [users, setUsers] = useState<UserAccount[] | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<UserRole>("contributor");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [directoryFilter, setDirectoryFilter] = useState<"active" | "archived">("active");
  const [passwordTarget, setPasswordTarget] = useState<{ user: UserAccount; activating: boolean } | null>(null);

  useEffect(() => {
    api.users().then(setUsers).catch(setLoadError);
  }, []);

  function replace(updated: UserAccount): void {
    setUsers((current) => current?.map((item) => item.id === updated.id ? updated : item) ?? null);
  }

  async function create(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true); setActionError(null); setMessage(null);
    try {
      const created = await api.createUser({ username, email, role, password });
      setUsers((current) => [...(current ?? []), created]);
      setUsername(""); setEmail(""); setRole("contributor"); setPassword("");
      setMessage(`Cuenta «${created.username}» creada.`);
    } catch (cause) { setActionError(describeError(cause)); }
    finally { setBusy(false); }
  }

  async function changeRole(user: UserAccount, nextRole: UserRole): Promise<void> {
    setActionError(null); setMessage(null);
    try {
      replace(await api.updateUser(user.id, { role: nextRole }));
      setMessage(`Rol de «${user.username}» actualizado.`);
    } catch (cause) { setActionError(describeError(cause)); }
  }

  async function toggleAccess(user: UserAccount): Promise<void> {
    setActionError(null); setMessage(null);
    if (!user.canSignIn) {
      setPasswordTarget({ user, activating: true });
      return;
    }
    if (!window.confirm(`¿Desactivar el acceso de «${user.username}» y cerrar sus sesiones?`)) return;
    try {
      replace(await api.updateUser(user.id, { canSignIn: false }));
      setMessage(`Acceso de «${user.username}» desactivado.`);
    } catch (cause) { setActionError(describeError(cause)); }
  }

  function resetPassword(user: UserAccount): void {
    setActionError(null); setMessage(null);
    setPasswordTarget({ user, activating: false });
  }

  async function toggleArchived(user: UserAccount): Promise<void> {
    setActionError(null); setMessage(null);
    if (!user.archived && !window.confirm(`¿Archivar «${user.username}» y cerrar sus sesiones?`)) return;
    try {
      const updated = await api.updateUser(user.id, { archived: !user.archived });
      replace(updated);
      setMessage(updated.archived
        ? `Cuenta «${user.username}» archivada.`
        : `Cuenta «${user.username}» restaurada.`);
    } catch (cause) { setActionError(describeError(cause)); }
  }

  if (loadError !== null) return <ErrorNotice title="No se pudieron cargar las cuentas" cause={loadError} />;
  if (users === null) return <p className="loading">Cargando cuentas…</p>;

  const activeUsers = users.filter((user) => !user.archived && user.canSignIn).length;
  const archivedUsers = users.filter((user) => user.archived).length;
  const adminUsers = users.filter((user) => !user.archived && user.role === "admin").length;
  const visibleUsers = users.filter((user) => user.archived === (directoryFilter === "archived"));

  return (
    <section className="user-admin">
      <div className="page-heading">
        <div>
          <span className="eyebrow">{heading.admin}</span>
          <h1>{heading.title}</h1>
          <p>{heading.description}</p>
        </div>
        <div className="user-stats" aria-label={heading.summary}>
          <span><strong>{users.length}</strong> {heading.accounts}</span>
          <span><strong>{activeUsers}</strong> {heading.active}</span>
          <span><strong>{archivedUsers}</strong> {heading.archived}</span>
          <span><strong>{adminUsers}</strong> admin</span>
        </div>
      </div>

      {actionError !== null && <p className="form-message is-error" role="alert">{actionError}</p>}
      {message !== null && <p className="form-message is-success" role="status">{message}</p>}

      <div className="admin-section-heading">
        <div><span className="eyebrow">{heading.directory}</span><h2>{heading.existing}</h2></div>
        <div className="directory-filters" role="group" aria-label="Filtrar cuentas">
          <button type="button" className={`button is-quiet${directoryFilter === "active" ? " is-selected" : ""}`} onClick={() => setDirectoryFilter("active")}>Activas</button>
          <button type="button" className={`button is-quiet${directoryFilter === "archived" ? " is-selected" : ""}`} onClick={() => setDirectoryFilter("archived")}>Archivadas ({archivedUsers})</button>
        </div>
      </div>
      <div className="user-list">
        {visibleUsers.map((user) => {
          const canManage = !user.protected || user.id === actingUserId;
          return (
          <article className={`user-row ${user.id === actingUserId ? "is-current" : ""}`} key={user.id}>
            <div className="user-avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</div>
            <div className="user-identity">
              <div><strong>{user.username}</strong>{user.id === actingUserId && <small>Tu cuenta</small>}{user.protected && <small>Protegida</small>}</div>
              <span>{user.email}</span>
            </div>
            <label><span>Rol</span><RoleSelect value={user.role} disabled={!canManage} onChange={(next) => void changeRole(user, next)} /></label>
            <span className={`account-state ${user.canSignIn ? "is-active" : ""}`}><i />{user.archived ? "Archivada" : user.canSignIn ? "Activo" : "Sin acceso"}</span>
            <div className="action-row">
              {!user.archived && <button className="button is-quiet" type="button" disabled={!canManage} onClick={() => resetPassword(user)}>Restablecer clave</button>}
              {!user.archived && <button className={`button ${user.canSignIn ? "is-danger" : "is-primary"}`} type="button" disabled={!canManage} onClick={() => void toggleAccess(user)}>{user.canSignIn ? "Desactivar" : "Activar"}</button>}
              <button className={`button ${user.archived ? "is-primary" : "is-quiet"}`} type="button" disabled={!canManage} onClick={() => void toggleArchived(user)}>{user.archived ? "Restaurar" : "Archivar"}</button>
            </div>
          </article>
          );
        })}
      </div>

      <form className="create-user" onSubmit={(event) => void create(event)}>
        <div className="create-user-heading"><span className="eyebrow">{heading.newAccount}</span><h2>{heading.grant}</h2><p>{heading.grantDescription}</p></div>
        <label className="field"><span className="field-label">Usuario</span><input value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" required /></label>
        <label className="field"><span className="field-label">Email</span><input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" required /></label>
        <label className="field"><span className="field-label">Rol</span><RoleSelect value={role} onChange={setRole} /></label>
        <label className="field"><span className="field-label">Contraseña inicial</span><input type="password" minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" required /></label>
        <div className="create-user-footer"><span>La contraseña debe tener al menos 10 caracteres.</span><button className="button is-primary" type="submit" disabled={busy}>{busy ? "Creando…" : "Crear cuenta"}</button></div>
      </form>

      {passwordTarget !== null && (
        <PasswordModal
          user={passwordTarget.user}
          activating={passwordTarget.activating}
          onClose={() => setPasswordTarget(null)}
          onSaved={(updated) => {
            replace(updated);
            setPasswordTarget(null);
            setMessage(passwordTarget.activating
              ? `Acceso de «${updated.username}» activado.`
              : `Contraseña de «${updated.username}» restablecida; sus sesiones se cerraron.`);
          }}
        />
      )}
    </section>
  );
}
