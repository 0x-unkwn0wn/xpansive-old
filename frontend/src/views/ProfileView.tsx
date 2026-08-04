import { useState } from "react";
import { api, describeError } from "../api/client.js";
import type { User } from "../api/types.js";

export function ProfileView({ user, onUpdated }: { user: User; onUpdated: (user: User) => void }) {
  const [username, setUsername] = useState(user.username);
  const [email, setEmail] = useState(user.email);
  const [bio, setBio] = useState(user.bio);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function submit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setSaving(true); setError(null); setSaved(false);
    try {
      const updated = await api.updateProfile({ username, email, bio });
      onUpdated(updated);
      setSaved(true);
    } catch (cause) {
      setError(describeError(cause));
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="profile-page">
      <div className="profile-heading">
        <div className="profile-avatar" aria-hidden="true">{user.username.slice(0, 1).toUpperCase()}</div>
        <div><span className="eyebrow">Mi cuenta</span><h1>Perfil</h1><p>La identidad que acompaña tus propuestas y revisiones.</p></div>
      </div>
      <form className="profile-form" onSubmit={(event) => void submit(event)}>
        <label className="field"><span className="field-label">Nombre de usuario</span><input value={username} onChange={(event) => setUsername(event.target.value)} maxLength={60} autoComplete="username" required /><span className="field-hint">Es único y aparece en la historia del grafo.</span></label>
        <label className="field"><span className="field-label">Email</span><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} maxLength={200} autoComplete="email" required /></label>
        <label className="field profile-bio"><span className="field-label">Biografía</span><textarea value={bio} onChange={(event) => setBio(event.target.value)} maxLength={1000} rows={7} placeholder="Cuenta brevemente en qué trabajas o qué áreas mantienes…" /><span className="field-hint">{bio.length}/1000 caracteres</span></label>
        {error !== null && <p className="form-message is-error" role="alert">{error}</p>}
        {saved && <p className="form-message is-success" role="status">Perfil guardado.</p>}
        <div className="profile-actions"><span className={`role-chip role-${user.role}`}>{user.role}</span><button className="button is-primary" type="submit" disabled={saving}>{saving ? "Guardando…" : "Guardar perfil"}</button></div>
      </form>
    </section>
  );
}
