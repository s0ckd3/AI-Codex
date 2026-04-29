import fp from "fastify-plugin";
import { config } from "../config.js";

declare module "fastify" {
  interface FastifyRequest {
    user?: { id: string; role: "admin" };
  }
}

export const authPlugin = fp(async (fastify) => {
  fastify.addHook("preHandler", async (request) => {
    if (request.url === "/health") {
      return;
    }

    const authHeader = request.headers.authorization;
    const apiKeyHeader = request.headers["x-api-key"];
    const token = authHeader?.replace("Bearer ", "").trim() ?? String(apiKeyHeader ?? "");

    if (!token || token !== config.API_KEY) {
      throw fastify.httpErrors.unauthorized("Invalid API key");
    }

    request.user = { id: "local-user", role: "admin" };
  });
});
