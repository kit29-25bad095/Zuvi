import {
  McpServer,
  type McpRequestContext,
  type McpServerFactory,
} from "@modelcontextprotocol/server";
import {
  createCommerceApiClient,
  type CommerceApiClient,
} from "../client/commerce-api.client.js";
import { env } from "../config/env.js";
import {
  registerTools,
  type ToolRegistrationContext,
} from "../tools/index.js";

export const MCP_SERVER_NAME = "zuvi-mcp-server";
export const MCP_SERVER_VERSION = "0.0.0";

export interface ZuviMcpServerFactoryOptions {
  readonly commerceApiUrl?: string;
  readonly fetchImpl?: typeof fetch;
  readonly registerToolsImpl?: (
    server: McpServer,
    context: ToolRegistrationContext
  ) => void;
}

function extractAuthorizationHeader(ctx: McpRequestContext): string | undefined {
  const headerValue = ctx.requestInfo?.headers.get("authorization");
  if (!headerValue) {
    return undefined;
  }
  const trimmed = headerValue.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function createZuviMcpServerFactory(
  options: ZuviMcpServerFactoryOptions = {}
): McpServerFactory {
  const baseUrl = options.commerceApiUrl ?? env.commerceApiUrl;
  const fetchImpl = options.fetchImpl;
  const register = options.registerToolsImpl ?? registerTools;

  return (ctx: McpRequestContext) => {
    const server = new McpServer({
      name: MCP_SERVER_NAME,
      version: MCP_SERVER_VERSION,
    });

    const authorization = extractAuthorizationHeader(ctx);
    const commerceApi: CommerceApiClient = createCommerceApiClient({
      baseUrl,
      authorization,
      fetchImpl,
    });

    register(server, {
      commerceApi,
    });

    return server;
  };
}

export const createZuviMcpServer: McpServerFactory = createZuviMcpServerFactory();
