import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, SESSION_EXPIRED_EVENT } from "../src/api/client.js";
import type { User } from "../src/api/types.js";
import { SessionPanel } from "../src/components/SessionPanel.js";

const user: User = {
  id: "00000000-0000-0000-0000-000000000001",
  username: "autor",
  email: "autor@test.local",
  role: "contributor",
  bio: "",
};

afterEach(() => vi.restoreAllMocks());

describe("SessionPanel", () => {
  it("abre el formulario y comunica un login correcto", async () => {
    vi.spyOn(api, "login").mockResolvedValue({ user, expiresAt: new Date().toISOString() });
    const onSignedIn = vi.fn();
    const interaction = userEvent.setup();
    render(<SessionPanel user={null} onSignedIn={onSignedIn} onSignedOut={vi.fn()} />);

    await interaction.keyboard("{Control>}{Alt>}l{/Alt}{/Control}");
    await interaction.type(screen.getByLabelText("Usuario o email"), "autor");
    await interaction.type(screen.getByLabelText("Contraseña"), "contrasena-segura");
    await interaction.click(screen.getByRole("button", { name: "Entrar" }));

    expect(api.login).toHaveBeenCalledWith("autor", "contrasena-segura");
    expect(onSignedIn).toHaveBeenCalledWith(user);
  });

  it("muestra el mensaje estable de un fallo de credenciales", async () => {
    vi.spyOn(api, "login").mockRejectedValue(
      new ApiError(401, "unauthorized", "Usuario o contrasena incorrectos."),
    );
    const interaction = userEvent.setup();
    render(<SessionPanel user={null} onSignedIn={vi.fn()} onSignedOut={vi.fn()} />);

    await interaction.keyboard("{Control>}{Alt>}l{/Alt}{/Control}");
    await interaction.type(screen.getByLabelText("Usuario o email"), "autor");
    await interaction.type(screen.getByLabelText("Contraseña"), "equivocada");
    await interaction.click(screen.getByRole("button", { name: "Entrar" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Usuario o contrasena incorrectos.",
    );
  });

  it("sale localmente incluso si la API no responde", async () => {
    vi.spyOn(api, "logout").mockRejectedValue(new Error("sin red"));
    const onSignedOut = vi.fn();
    const interaction = userEvent.setup();
    render(<SessionPanel user={user} onSignedIn={vi.fn()} onSignedOut={onSignedOut} />);

    await interaction.click(screen.getByRole("button", { name: "Salir" }));

    expect(api.logout).toHaveBeenCalledOnce();
    expect(onSignedOut).toHaveBeenCalledOnce();
  });

  it("abre el login cuando el servidor invalida la sesion", () => {
    const view = render(
      <SessionPanel user={user} onSignedIn={vi.fn()} onSignedOut={vi.fn()} />,
    );

    act(() => window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT)));
    view.rerender(
      <SessionPanel user={null} onSignedIn={vi.fn()} onSignedOut={vi.fn()} />,
    );

    expect(screen.getByLabelText("Usuario o email")).toBeVisible();
    expect(screen.getByLabelText("Contraseña")).toBeVisible();
  });

  it("no muestra ningun acceso visible antes del atajo", async () => {
    const interaction = userEvent.setup();
    render(<SessionPanel user={null} onSignedIn={vi.fn()} onSignedOut={vi.fn()} />);

    expect(screen.queryByRole("button", { name: /entrar|inicio de sesión/i })).not.toBeInTheDocument();
    await interaction.keyboard("{Control>}{Alt>}l{/Alt}{/Control}");
    expect(screen.getByRole("dialog", { name: "Iniciar sesión" })).toBeVisible();
  });
});
