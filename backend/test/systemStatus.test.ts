import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/api/app.js";
import { closeDb } from "../src/db/client.js";
import { sessionCookie, setupFixtures, type Fixtures } from "./helpers/fixtures.js";

let server: Server;
let baseUrl: string;
let fx: Fixtures;

beforeAll(async () => {
  server = createApp().listen(0);
  await new Promise<void>((resolve) => server.once("listening", resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
beforeEach(async () => { fx = await setupFixtures(); });
afterEach(() => { vi.unstubAllEnvs(); });
afterAll(async () => { await new Promise<void>((resolve) => server.close(() => resolve())); await closeDb(); });

async function statusFor(user: Fixtures["users"][keyof Fixtures["users"]]) {
  return fetch(`${baseUrl}/api/admin/system-status`, { headers: { Cookie: await sessionCookie(user) } });
}

describe("estado del sistema", () => {
  it("solo permite consultar el panel a un admin", async () => {
    vi.stubEnv("BUILD_TIME", "");
    expect((await statusFor(fx.users.author)).status).toBe(403);
    const response = await statusFor(fx.users.admin);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: "operational",
      api: { status: "operational" },
      database: { status: "operational" },
      build: { builtAt: null },
      metrics: { spaces: 1, areas: 2, users: 4 },
    });

    const audit = await fetch(`${baseUrl}/api/admin/audit-log?limit=10&offset=0`, {
      headers: { Cookie: await sessionCookie(fx.users.admin) },
    });
    expect(audit.status).toBe(200);
    expect(await audit.json()).toMatchObject({
      total: 2,
      items: [
        { actor: fx.users.admin.username, action: "view_system_status", outcome: "success", ipMasked: "127.0.0.x" },
        { actor: fx.users.author.username, action: "view_system_status", outcome: "rejected", ipMasked: "127.0.0.x" },
      ],
    });
  });
});
