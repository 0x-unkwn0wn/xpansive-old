import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../src/api/client.js";
import type { User } from "../src/api/types.js";
import { ProfileView } from "../src/views/ProfileView.js";

const user: User = {
  id: "00000000-0000-0000-0000-000000000001",
  username: "autor",
  email: "autor@test.local",
  role: "contributor",
  bio: "Bio anterior",
};

afterEach(() => vi.restoreAllMocks());

describe("ProfileView", () => {
  it("guarda los campos editados y actualiza la sesion", async () => {
    const updated = { ...user, username: "autora", bio: "Nueva biografia" };
    vi.spyOn(api, "updateProfile").mockResolvedValue(updated);
    const onUpdated = vi.fn();
    const interaction = userEvent.setup();
    render(<ProfileView user={user} onUpdated={onUpdated} onSignedOut={vi.fn()} />);

    const username = screen.getByLabelText(/Nombre de usuario/);
    const bio = screen.getByLabelText(/Biografía/);
    await interaction.clear(username);
    await interaction.type(username, "autora");
    await interaction.clear(bio);
    await interaction.type(bio, "Nueva biografia");
    await interaction.click(screen.getByRole("button", { name: "Guardar perfil" }));

    expect(api.updateProfile).toHaveBeenCalledWith({
      username: "autora",
      email: "autor@test.local",
      bio: "Nueva biografia",
    });
    expect(onUpdated).toHaveBeenCalledWith(updated);
    expect(await screen.findByRole("status")).toHaveTextContent("Perfil guardado.");
  });

  it("mantiene el formulario y muestra el error de la API", async () => {
    vi.spyOn(api, "updateProfile").mockRejectedValue(
      new ApiError(409, "conflict", "Ese nombre de usuario ya existe."),
    );
    const interaction = userEvent.setup();
    render(<ProfileView user={user} onUpdated={vi.fn()} onSignedOut={vi.fn()} />);

    await interaction.click(screen.getByRole("button", { name: "Guardar perfil" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Ese nombre de usuario ya existe.",
    );
    expect(screen.getByLabelText(/Nombre de usuario/)).toHaveValue("autor");
  });

  it("cambia la contraseña y cierra la sesión local", async () => {
    vi.spyOn(api, "changePassword").mockResolvedValue(undefined);
    const onSignedOut = vi.fn();
    const interaction = userEvent.setup();
    render(<ProfileView user={user} onUpdated={vi.fn()} onSignedOut={onSignedOut} />);

    await interaction.type(screen.getByLabelText(/^Contraseña nueva/), "contrasena-nueva");
    await interaction.type(screen.getByLabelText("Confirmar contraseña nueva"), "contrasena-nueva");
    await interaction.click(screen.getByRole("button", { name: "Cambiar contraseña" }));

    expect(api.changePassword).toHaveBeenCalledWith("contrasena-nueva");
    expect(onSignedOut).toHaveBeenCalledOnce();
  });
});
