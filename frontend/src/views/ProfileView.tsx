import { useState } from "react";
import { api, describeError } from "../api/client.js";
import type { User } from "../api/types.js";
import { useI18n } from "../i18n.js";

export function ProfileView({ user, onUpdated, onSignedOut }: { user: User; onUpdated: (user: User) => void; onSignedOut: () => void }) {
  const { locale } = useI18n(); const en = locale === "en";
  const [username, setUsername] = useState(user.username); const [email, setEmail] = useState(user.email);
  const [bio, setBio] = useState(user.bio); const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null); const [saved, setSaved] = useState(false);
  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault(); setSaving(true); setError(null); setSaved(false);
    try { const updated = await api.updateProfile({ username, email, bio }); onUpdated(updated); setSaved(true); }
    catch (cause) { setError(describeError(cause)); } finally { setSaving(false); }
  }
  return <section className="profile-page">
    <div className="profile-heading"><div className="profile-avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</div>
      <div><span className="eyebrow">{en ? "My account" : "Mi cuenta"}</span><h1>{en ? "Profile" : "Perfil"}</h1><p>{en ? "The identity attached to your proposals and reviews." : "La identidad que acompaña tus propuestas y revisiones."}</p></div></div>
    <form className="profile-form" onSubmit={(event) => void submit(event)}>
      <label className="field"><span className="field-label">{en ? "Username" : "Nombre de usuario"}</span><input value={username} onChange={(event) => setUsername(event.target.value)} maxLength={60} autoComplete="username" required /><span className="field-hint">{en ? "It is unique and appears in the graph history." : "Es único y aparece en la historia del grafo."}</span></label>
      <label className="field"><span className="field-label">Email</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={200} autoComplete="email" required /></label>
      <label className="field profile-bio"><span className="field-label">{en ? "Bio" : "Biografía"}</span><textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={1000} rows={7} placeholder={en ? "Briefly describe your work or the areas you maintain…" : "Cuenta brevemente en qué trabajas o qué áreas mantienes…"} /><span className="field-hint">{bio.length}/1000 {en ? "characters" : "caracteres"}</span></label>
      {error !== null && <p className="form-message is-error" role="alert">{error}</p>}
      {saved && <p className="form-message is-success" role="status">{en ? "Profile saved." : "Perfil guardado."}</p>}
      <div className="profile-actions"><span className={`role-chip role-${user.role}`}>{user.role}</span><button className="button is-primary" type="submit" disabled={saving}>{saving ? (en ? "Saving…" : "Guardando…") : (en ? "Save profile" : "Guardar perfil")}</button></div>
    </form><PasswordForm onSignedOut={onSignedOut} /></section>;
}

function PasswordForm({ onSignedOut }: { onSignedOut: () => void }) {
  const { locale } = useI18n(); const en = locale === "en";
  const [newPassword, setNewPassword] = useState(""); const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false); const [error, setError] = useState<string | null>(null);
  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault(); setError(null);
    if (newPassword !== confirmation) { setError(en ? "The confirmation does not match the new password." : "La confirmación no coincide con la contraseña nueva."); return; }
    setSaving(true); try { await api.changePassword(newPassword); onSignedOut(); }
    catch (cause) { setError(describeError(cause)); } finally { setSaving(false); }
  }
  return <section className="profile-security" aria-labelledby="profile-password-title">
    <div className="profile-section-heading"><span className="eyebrow">{en ? "Security" : "Seguridad"}</span><h2 id="profile-password-title">{en ? "Change password" : "Cambiar contraseña"}</h2><p>{en ? "Saving it will close all your active sessions." : "Al guardarla se cerrarán todas tus sesiones abiertas."}</p></div>
    <form className="profile-form" onSubmit={(event) => void submit(event)}>
      <label className="field"><span className="field-label">{en ? "New password" : "Contraseña nueva"}</span><input type="password" value={newPassword} onChange={(event) => setNewPassword(event.target.value)} minLength={10} autoComplete="new-password" required /><span className="field-hint">{en ? "At least 10 characters." : "Mínimo 10 caracteres."}</span></label>
      <label className="field"><span className="field-label">{en ? "Confirm new password" : "Confirmar contraseña nueva"}</span><input type="password" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} minLength={10} autoComplete="new-password" required /></label>
      {error !== null && <p className="form-message is-error" role="alert">{error}</p>}
      <div className="profile-actions"><span /><button className="button is-primary" type="submit" disabled={saving}>{saving ? (en ? "Changing…" : "Cambiando…") : (en ? "Change password" : "Cambiar contraseña")}</button></div>
    </form></section>;
}
