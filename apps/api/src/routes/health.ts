import type { FastifyPluginAsync } from "fastify";

export const healthRoutes: FastifyPluginAsync = async (app) => {
  app.get("/health", async () => {
    return {
      ok: true,
      service: "giveblack-api",
      ts: new Date().toISOString()
    };
  });

  if (process.env.NODE_ENV !== "development") {
    app.get("/", async () => {
      return { ok: true, service: "giveblack-api" };
    });
  }
};
