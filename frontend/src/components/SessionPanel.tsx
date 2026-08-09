/**
 * Entrar y salir.
 *
 * Sustituye al selector de «Actuando como», que era la autenticacion simulada
 * del MVP: cualquiera elegia ser admin desde un desplegable. Ahora quien edita
 * tiene cuenta y entra con contrasena.
 *
 * Sin sesión no se muestra ningún acceso visible. El formulario se abre con el
 * atajo Ctrl+Alt+L para mantener oculto el proceso editorial.
 */
import { useEffect, useRef, useState } from "react";
import { api, describeError, SESSION_EXPIRED_EVENT } from "../api/client.js";
import type { User } from "../api/types.js";
import { hrefFor } from "../router.js";
import { useI18n } from "../i18n.js";

export const OPEN_LOGIN_EVENT = "phoenix:open-login";

interface Props {
  user: User | null;
  onSignedIn: (user: User) => void;
  onSignedOut: () => void;
}

const ROLE_LABEL: Record<User["role"], string> = {
  contributor: "contribuye",
  reviewer: "revisa",
  admin: "admin",
};

export function SessionPanel({ user, onSignedIn, onSignedOut }: Props) {
  const { locale } = useI18n(); const en = locale === "en";
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const openLogin = () => setOpen(true);
    window.addEventListener(SESSION_EXPIRED_EVENT, openLogin);
    window.addEventListener(OPEN_LOGIN_EVENT, openLogin);
    return () => {
      window.removeEventListener(SESSION_EXPIRED_EVENT, openLogin);
      window.removeEventListener(OPEN_LOGIN_EVENT, openLogin);
    };
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if (user === null && event.ctrlKey && event.altKey && event.key.toLowerCase() === "l") {
        event.preventDefault();
        setOpen(true);
      } else if (event.key === "Escape") {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, [user]);

  if (user !== null) {
    return (
      <div className="actor">
        <span className="actor-label">{en ? "Session" : "Sesión"}</span>
        <a className="actor-name" href={hrefFor({ view: "profile" })} title={en ? "Edit my profile" : "Editar mi perfil"}>{user.username}</a>
        <span className={`role-chip role-${user.role}`}>{en ? user.role : ROLE_LABEL[user.role]}</span>
        <button
          type="button"
          className="button is-quiet"
          onClick={() => {
            // El fallo no cambia el desenlace: la cookie es httpOnly y no se
            // puede limpiar desde aqui, pero quedarse "dentro" tras pulsar
            // Salir es peor que olvidar una sesion que el servidor ya cerro.
            void api.logout().catch(() => undefined);
            onSignedOut();
          }}
        >
          {en ? "Sign out" : "Salir"}
        </button>
      </div>
    );
  }

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}
    >
      <section className="login-modal" role="dialog" aria-modal="true" aria-labelledby="login-modal-title">
        <div className="login-modal-heading">
          <div>
            <span className="eyebrow">{en ? "Private access" : "Acceso privado"}</span>
            <h2 id="login-modal-title">{en ? "Sign in" : "Iniciar sesión"}</h2>
          </div>
          <button type="button" className="modal-close" aria-label={en ? "Close" : "Cerrar"} onClick={() => setOpen(false)}>×</button>
        </div>
        <LoginForm
          onCancel={() => setOpen(false)}
          onSignedIn={(signed) => {
            setOpen(false);
            onSignedIn(signed);
          }}
        />
      </section>
    </div>
  );
}

interface FormProps {
  onSignedIn: (user: User) => void;
  onCancel: () => void;
}

function LoginForm({ onSignedIn, onCancel }: FormProps) {
  const { locale } = useI18n(); const en = locale === "en";
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const firstField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    firstField.current?.focus();
  }, []);

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { user } = await api.login(identifier, password);
      onSignedIn(user);
    } catch (cause: unknown) {
      // El mensaje viene del servidor y es deliberadamente vago ("usuario o
      // contrasena incorrectos"): decir cual de los dos falla convierte el
      // formulario en un buscador de cuentas validas.
      setError(describeError(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="login" onSubmit={submit}>
      <label className="field">
        <span className="field-label">{en ? "Username or email" : "Usuario o email"}</span>
        <input
          ref={firstField}
          value={identifier}
          onChange={(event) => setIdentifier(event.target.value)}
          autoComplete="username"
          required
        />
      </label>
      <label className="field">
        <span className="field-label">{en ? "Password" : "Contraseña"}</span>
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
        />
      </label>

      {error !== null && (
        <p className="login-error" role="alert">
          {error}
        </p>
      )}

      <div className="login-actions">
        <button type="submit" className="button is-primary" disabled={busy}>
          {busy ? (en ? "Signing in…" : "Entrando…") : (en ? "Sign in" : "Entrar")}
        </button>
        <button type="button" className="button is-quiet" onClick={onCancel}>
          {en ? "Cancel" : "Cancelar"}
        </button>
      </div>

      <p className="login-note">
        {en ? "Accounts are created by an administrator; public registration is not available." : "Las cuentas las crea un administrador: aquí no hay registro abierto."}
      </p>
    </form>
  );
}
