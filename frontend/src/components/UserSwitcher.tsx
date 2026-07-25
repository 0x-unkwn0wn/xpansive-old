/**
 * Selector de "actuar como".
 *
 * El MVP no tiene login: se elige un usuario sembrado y su id viaja en la
 * cabecera X-User-Id. Leer es publico, asi que se puede navegar sin elegir a
 * nadie; lo que cambia al elegirlo es que la API resuelve los permisos de esa
 * persona.
 */
import type { User } from "../api/types.js";

interface Props {
  users: readonly User[];
  actingUserId: string | null;
  onChange: (userId: string | null) => void;
}

const ROLE_LABEL: Record<User["role"], string> = {
  contributor: "contribuye",
  reviewer: "revisa",
  admin: "admin",
};

export function UserSwitcher({ users, actingUserId, onChange }: Props) {
  const acting = users.find((u) => u.id === actingUserId);

  return (
    <div className="actor">
      <label className="actor-label" htmlFor="actor-select">
        Actuando como
      </label>
      <select
        id="actor-select"
        value={actingUserId ?? ""}
        onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
      >
        <option value="">nadie (solo lectura)</option>
        {users.map((user) => (
          <option key={user.id} value={user.id}>
            {user.username}
          </option>
        ))}
      </select>
      {acting && (
        <span className={`role-chip role-${acting.role}`}>{ROLE_LABEL[acting.role]}</span>
      )}
    </div>
  );
}
