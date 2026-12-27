import type { McpServer } from "@modelcontextprotocol/server";
import type { CommerceApiClient } from "../client/commerce-api.client.js";
import { registerCartTools } from "./cart.tools.js";
import { registerDiscoveryTools } from "./discovery.tools.js";
import { registerOrderTools } from "./order.tools.js";
import { registerTrackingTools } from "./tracking.tools.js";

export interface ToolRegistrationContext {
  readonly commerceApi: CommerceApiClient;
}

export function registerTools(
  server: McpServer,
  context: ToolRegistrationContext
): void {
  registerDiscoveryTools(server, context);
  registerCartTools(server, context);
  registerOrderTools(server, context);
  registerTrackingTools(server, context);
}
