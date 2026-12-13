import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { startTestMongo } from "../../../tests/helpers/mongo";
import { createApi } from "./app";

describe("GET /api/health", () => {
  let mongo: Awaited<ReturnType<typeof startTestMongo>>;

  beforeAll(async () => {
    mongo = await startTestMongo();
  });

  afterAll(async () => {
    await mongo.stop();
  });

  it("responde ok quando o banco está acessível", async () => {
    const api = createApi({ getDb: async () => mongo.db });

    const res = await api.request("/api/health");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", db: "up" });
  });

  it("responde 503 quando o banco está fora", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const api = createApi({
      getDb: async () => {
        throw new Error("sem conexão");
      },
    });

    const res = await api.request("/api/health");

    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "degraded", db: "down" });
    expect(consoleError).toHaveBeenCalledWith(
      "[api]",
      expect.stringContaining("sem conexão"),
    );
    consoleError.mockRestore();
  });
});
