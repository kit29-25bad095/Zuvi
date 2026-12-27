import "server-only";
import { z } from "zod";

const nodeEnvSchema = z.enum(["development", "test", "production"]);

const httpUrlSchema = z
  .string()
  .trim()
  .url("Expected a valid HTTP/HTTPS URL.")
  .refine(
    (value) => {
      const parsed = new URL(value);
      return (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        parsed.username === "" &&
        parsed.password === "" &&
        parsed.search === "" &&
        parsed.hash === ""
      );
    },
    { message: "URL must use http/https without credentials, query, or hash." }
  )
  .transform((value) => value.replace(/\/+$/, ""));

export interface ServerConfig {
  readonly nodeEnv: z.infer<typeof nodeEnvSchema>;
  readonly isProduction: boolean;
  readonly commerceApiUrl: string;
  readonly mcpServerUrl: string;
  readonly geminiConfigured: boolean;
}

/**
 * Lazy server-only environment accessor.
 * Does not fail builds when optional future runtime integrations are unset.
 */
export function getServerConfig(): ServerConfig {
  const rawEnv = process.env.NODE_ENV?.trim() || "development";
  const nodeEnvParsed = nodeEnvSchema.safeParse(rawEnv);
  const nodeEnv = nodeEnvParsed.success ? nodeEnvParsed.data : "development";
  const isProduction = nodeEnv === "production";

  const rawCommerceUrl = process.env.COMMERCE_API_URL?.trim();
  let commerceApiUrl = "http://localhost:4000";
  if (rawCommerceUrl) {
    const parsed = httpUrlSchema.safeParse(rawCommerceUrl);
    if (!parsed.success) {
      throw new Error("Invalid COMMERCE_API_URL configuration.");
    }
    commerceApiUrl = parsed.data;
  } else if (isProduction) {
    throw new Error("COMMERCE_API_URL is required in production.");
  }

  const rawMcpUrl = process.env.MCP_SERVER_URL?.trim();
  let mcpServerUrl = "http://127.0.0.1:4100/mcp";
  if (rawMcpUrl) {
    const parsed = httpUrlSchema.safeParse(rawMcpUrl);
    if (!parsed.success) {
      throw new Error("Invalid MCP_SERVER_URL configuration.");
    }
    mcpServerUrl = parsed.data;
  } else if (isProduction) {
    throw new Error("MCP_SERVER_URL is required in production.");
  }

  return {
    nodeEnv,
    isProduction,
    commerceApiUrl,
    mcpServerUrl,
    geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
  };
}
