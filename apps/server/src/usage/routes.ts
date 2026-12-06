import { commandsResponseSchema, usageDashboardResponseSchema, usageResponseSchema } from "@wrapt/contracts";
import type { FastifyInstance } from "fastify";
import type { RouteServices } from "../api/services.js";

export async function registerUsageRoutes(app: FastifyInstance, services: RouteServices) {
  app.get("/commands", async () => commandsResponseSchema.parse(await services.commands.list()));
  app.get("/usage", async () => usageResponseSchema.parse(await services.usage.getUsage()));
  app.get("/usage/dashboard", async () => usageDashboardResponseSchema.parse(await services.analytics.dashboard()));
}
