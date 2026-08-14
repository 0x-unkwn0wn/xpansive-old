/**
 * UserAdminView es la unica superficie donde un admin cambia roles, credenciales
 * y acceso de otras cuentas. La proteccion de la cuenta sembrada (migracion 0022,
 * users.ts) es una invariante de seguridad real, no solo de UI: aqui se prueba
 * que el cliente respeta esa misma regla (nadie mas puede tocarla) en vez de
 * confiar en que el backend la rechace en silencio.
 */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "../src/api/client.js";
import type { UserAccount } from "../src/api/types.js";
import { UserAdminView } from "../src/views/UserAdminView.js";

const ACTING_ID = "00000000-0000-0000-0000-000000000001";
const OTHER_ADMIN_ID = "00000000-0000-0000-0000-000000000002";
const CONTRIBUTOR_ID = "00000000-0000-0000-0000-000000000003";

function account(overrides: Partial<UserAccount>): UserAccount {
  return {
    id: OTHER_ADMIN_ID,
    username: "otra-cuenta",
    email: "otra@test.local",
    role: "admin",
    bio: "",
    canSignIn: true,
    protected: false,
    archived: false,
    ...overrides,
  };
}

afterEach(() => vi.restoreAllMocks());

describe("UserAdminView — proteccion de la cuenta sembrada", () => {
  it("deshabilita rol, restablecer clave, desactivar y archivar para la cuenta protegida de otro admin", async () => {
    const protectedAccount = account({ id: OTHER_ADMIN_ID, username: "0x-unkwn0wn", protected: true });
    vi.spyOn(api, "users").mockResolvedValue([protectedAccount]);
    render(<UserAdminView actingUserId={ACTING_ID} />);

    const row = (await screen.findByText("0x-unkwn0wn")).closest("article")!;
    expect(within(row).getByText("Protegida")).toBeInTheDocument();
    expect(within(row).getByRole("combobox")).toBeDisabled();
    expect(within(row).getByRole("button", { name: "Restablecer clave" })).toBeDisabled();
    expect(within(row).getByRole("button", { name: "Desactivar" })).toBeDisabled();
    expect(within(row).getByRole("button", { name: "Archivar" })).toBeDisabled();
  });

  it("permite a la propia cuenta protegida gestionarse a si misma", async () => {
    const self = account({ id: ACTING_ID, username: "0x-unkwn0wn", protected: true });
    vi.spyOn(api, "users").mockResolvedValue([self]);
    render(<UserAdminView actingUserId={ACTING_ID} />);

    const row = (await screen.findByText("0x-unkwn0wn")).closest("article")!;
    expect(within(row).getByRole("combobox")).toBeEnabled();
    expect(within(row).getByRole("button", { name: "Restablecer clave" })).toBeEnabled();
  });

  it("una cuenta no protegida se gestiona sin restriccion", async () => {
    vi.spyOn(api, "users").mockResolvedValue([account({ id: CONTRIBUTOR_ID, username: "colaborador", role: "contributor", protected: false })]);
    render(<UserAdminView actingUserId={ACTING_ID} />);

    const row = (await screen.findByText("colaborador")).closest("article")!;
    expect(within(row).getByRole("combobox")).toBeEnabled();
    expect(within(row).getByRole("button", { name: "Desactivar" })).toBeEnabled();
  });
});

describe("UserAdminView — gestion de cuentas", () => {
  it("crea una cuenta y limpia el formulario", async () => {
    vi.spyOn(api, "users").mockResolvedValue([]);
    const created = account({ id: CONTRIBUTOR_ID, username: "nueva", email: "nueva@test.local", role: "contributor" });
    vi.spyOn(api, "createUser").mockResolvedValue(created);
    const interaction = userEvent.setup();
    render(<UserAdminView actingUserId={ACTING_ID} />);
    await screen.findByRole("button", { name: "Crear cuenta" });

    await interaction.type(screen.getByLabelText("Usuario"), "nueva");
    await interaction.type(screen.getByLabelText("Email"), "nueva@test.local");
    await interaction.type(screen.getByLabelText("Contraseña inicial"), "clave-larga-1");
    await interaction.click(screen.getByRole("button", { name: "Crear cuenta" }));

    expect(api.createUser).toHaveBeenCalledWith({
      username: "nueva",
      email: "nueva@test.local",
      role: "contributor",
      password: "clave-larga-1",
    });
    expect(await screen.findByRole("status")).toHaveTextContent("Cuenta «nueva» creada.");
    expect(screen.getByLabelText("Usuario")).toHaveValue("");
  });

  it("cambia el rol de una cuenta no protegida", async () => {
    vi.spyOn(api, "users").mockResolvedValue([account({ id: CONTRIBUTOR_ID, username: "colaborador", role: "contributor" })]);
    vi.spyOn(api, "updateUser").mockResolvedValue(account({ id: CONTRIBUTOR_ID, username: "colaborador", role: "reviewer" }));
    const interaction = userEvent.setup();
    render(<UserAdminView actingUserId={ACTING_ID} />);

    // Hay dos <select> en pantalla: el de la fila y el del formulario de alta.
    // El de la fila es el unico dentro del listado de cuentas existentes.
    const row = (await screen.findByText("colaborador")).closest("article")!;
    await interaction.selectOptions(within(row).getByRole("combobox"), "reviewer");

    expect(api.updateUser).toHaveBeenCalledWith(CONTRIBUTOR_ID, { role: "reviewer" });
    expect(await screen.findByRole("status")).toHaveTextContent("Rol de «colaborador» actualizado.");
  });

  it("pide confirmacion antes de desactivar el acceso y respeta la cancelacion", async () => {
    vi.spyOn(api, "users").mockResolvedValue([account({ id: CONTRIBUTOR_ID, username: "colaborador" })]);
    const updateUser = vi.spyOn(api, "updateUser");
    vi.spyOn(window, "confirm").mockReturnValue(false);
    const interaction = userEvent.setup();
    render(<UserAdminView actingUserId={ACTING_ID} />);

    await interaction.click(await screen.findByRole("button", { name: "Desactivar" }));

    expect(window.confirm).toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("desactiva el acceso tras confirmar", async () => {
    vi.spyOn(api, "users").mockResolvedValue([account({ id: CONTRIBUTOR_ID, username: "colaborador" })]);
    vi.spyOn(api, "updateUser").mockResolvedValue(account({ id: CONTRIBUTOR_ID, username: "colaborador", canSignIn: false }));
    vi.spyOn(window, "confirm").mockReturnValue(true);
    const interaction = userEvent.setup();
    render(<UserAdminView actingUserId={ACTING_ID} />);

    await interaction.click(await screen.findByRole("button", { name: "Desactivar" }));

    expect(api.updateUser).toHaveBeenCalledWith(CONTRIBUTOR_ID, { canSignIn: false });
    expect(await screen.findByRole("status")).toHaveTextContent("Acceso de «colaborador» desactivado.");
  });

  it("restablecer clave abre el modal, valida longitud minima y coincidencia antes de enviar", async () => {
    vi.spyOn(api, "users").mockResolvedValue([account({ id: CONTRIBUTOR_ID, username: "colaborador" })]);
    const updateUser = vi.spyOn(api, "updateUser");
    const interaction = userEvent.setup();
    render(<UserAdminView actingUserId={ACTING_ID} />);

    await interaction.click(await screen.findByRole("button", { name: "Restablecer clave" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    // corta: no llega a las 10 exigidas por el propio input (minLength) asi
    // que forzamos el envio via el formulario en vez de un click de boton real.
    await interaction.type(screen.getByLabelText(/Nueva contraseña/), "corta");
    await interaction.type(screen.getByLabelText("Confirmar contraseña"), "corta");
    screen.getByRole("dialog").querySelector("form")!.requestSubmit();
    expect(await screen.findByRole("alert")).toHaveTextContent("al menos 10 caracteres");
    expect(updateUser).not.toHaveBeenCalled();

    await interaction.clear(screen.getByLabelText(/Nueva contraseña/));
    await interaction.type(screen.getByLabelText(/Nueva contraseña/), "clave-larga-1");
    await interaction.clear(screen.getByLabelText("Confirmar contraseña"));
    await interaction.type(screen.getByLabelText("Confirmar contraseña"), "clave-distinta-1");
    await interaction.click(screen.getByRole("button", { name: "Cambiar contraseña" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("no coinciden");
    expect(updateUser).not.toHaveBeenCalled();

    updateUser.mockResolvedValue(account({ id: CONTRIBUTOR_ID, username: "colaborador" }));
    await interaction.clear(screen.getByLabelText("Confirmar contraseña"));
    await interaction.type(screen.getByLabelText("Confirmar contraseña"), "clave-larga-1");
    await interaction.click(screen.getByRole("button", { name: "Cambiar contraseña" }));

    expect(updateUser).toHaveBeenCalledWith(CONTRIBUTOR_ID, { password: "clave-larga-1", canSignIn: true });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("muestra el error de la API dentro del modal sin cerrarlo", async () => {
    vi.spyOn(api, "users").mockResolvedValue([account({ id: CONTRIBUTOR_ID, username: "colaborador" })]);
    vi.spyOn(api, "updateUser").mockRejectedValue(new ApiError(403, "forbidden", "No autorizado."));
    const interaction = userEvent.setup();
    render(<UserAdminView actingUserId={ACTING_ID} />);

    await interaction.click(await screen.findByRole("button", { name: "Restablecer clave" }));
    await interaction.type(screen.getByLabelText(/Nueva contraseña/), "clave-larga-1");
    await interaction.type(screen.getByLabelText("Confirmar contraseña"), "clave-larga-1");
    await interaction.click(screen.getByRole("button", { name: "Cambiar contraseña" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("No autorizado.");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });
});
