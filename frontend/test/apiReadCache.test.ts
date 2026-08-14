import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, clearPublicReadCache, prefetchPublicHref } from "../src/api/client.js";

function jsonResponse(payload: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(payload),
  } as Response;
}

describe("public API read cache", () => {
  beforeEach(() => {
    clearPublicReadCache();
    vi.restoreAllMocks();
  });

  it("deduplicates concurrent reads and reuses the result on navigation", async () => {
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: "1", slug: "tcp", name: "TCP" }));
    vi.stubGlobal("fetch", fetchMock);

    const [first, second] = await Promise.all([api.concept("tcp"), api.concept("tcp")]);
    const third = await api.concept("tcp");

    expect(first).toEqual(second);
    expect(third.slug).toBe("tcp");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("prefetches concept data from internal links", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => Promise.resolve(
      url.includes("/relations?")
        ? jsonResponse({ items: [], total: 0, limit: 500, offset: 0 })
        : jsonResponse({ id: "1", slug: "tcp", name: "TCP" }),
    ));
    vi.stubGlobal("fetch", fetchMock);

    prefetchPublicHref("/conceptos/tcp");
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await api.concept("tcp");

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes("status=deprecated"))).toBe(true);
  });
});
