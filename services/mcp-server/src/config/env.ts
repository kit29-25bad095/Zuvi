import {
  localhostAllowedHostnames,
  localhostAllowedOrigins,
} from "@modelcontextprotocol/server";
import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";

const currentDir = dirname(fileURLToPath(import.meta.url));

dotenv.config({
  path: resolve(currentDir, "../../../../.env"),
  quiet: true,
});

const nodeEnvSchema = z.enum(["development", "test", "production"]);

const portValueSchema = (envName: string) =>
  z
    .string()
    .trim()
    .regex(/^\d+$/, `${envName} must be a positive integer.`)
    .transform((value) => Number(value))
    .refine((port) => Number.isInteger(port) && port >= 1 && port <= 65535, {
      message: `${envName} must be between 1 and 65535.`,
    });

/**
 * Resolves the MCP server listening port safely:
 * - Honors MCP_PORT when set.
 * - Falls back to standard PORT (used by Railway and other hosts).
 * - Defaults to 4100 when neither is set (preserves local dev default).
 * - Fails fast if BOTH MCP_PORT and PORT are set to different values.
 */
export function resolveMcpPort(
  rawMcpPort: string | undefined = process.env.MCP_PORT,
  rawPort: string | undefined = process.env.PORT
): number {
  const mcpPortInput = rawMcpPort?.trim();
  const portInput = rawPort?.trim();

  let parsedMcpPort: number | undefined;
  if (mcpPortInput && mcpPortInput.length > 0) {
    const result = portValueSchema("MCP_PORT").safeParse(mcpPortInput);
    if (!result.success) {
      throw new Error(result.error.issues[0]?.message ?? "Invalid MCP_PORT.");
    }
    parsedMcpPort = result.data;
  }

  let parsedPort: number | undefined;
  if (portInput && portInput.length > 0) {
    const result = portValueSchema("PORT").safeParse(portInput);
    if (!result.success) {
      throw new Error(result.error.issues[0]?.message ?? "Invalid PORT.");
    }
    parsedPort = result.data;
  }

  if (parsedMcpPort !== undefined && parsedPort !== undefined && parsedMcpPort !== parsedPort) {
    throw new Error("MCP_PORT and PORT must match when both are set.");
  }

  return parsedMcpPort ?? parsedPort ?? 4100;
}

const httpUrlSchema = z
  .string()
  .trim()
  .url("COMMERCE_API_URL must be a valid URL.")
  .refine(
    (value) => {
      const protocol = new URL(value).protocol;
      return protocol === "http:" || protocol === "https:";
    },
    { message: "COMMERCE_API_URL must use http or https protocol." }
  )
  .refine(
    (value) => {
      const parsed = new URL(value);
      return parsed.username === "" && parsed.password === "";
    },
    { message: "COMMERCE_API_URL must not include credentials." }
  )
  .refine(
    (value) => {
      const parsed = new URL(value);
      return parsed.search === "" && parsed.hash === "";
    },
    { message: "COMMERCE_API_URL must not include query parameters or fragments." }
  )
  .transform((value) => value.replace(/\/+$/, ""));

const CONTROL_OR_WHITESPACE_RE = /[\u0000-\u0020\u007F]/;

function parseHostBind(rawHost: string | undefined, nodeEnv: McpEnv["nodeEnv"]): string | undefined {
  const trimmed = rawHost?.trim();
  if (!trimmed) {
    return nodeEnv === "production" ? undefined : "127.0.0.1";
  }
  if (CONTROL_OR_WHITESPACE_RE.test(trimmed)) {
    throw new Error("MCP_HOST must not contain whitespace or control characters.");
  }
  return trimmed;
}

export function parseHostnameEntry(entry: string, envName: string): string {
  if (entry.length === 0) {
    throw new Error(`${envName} contains an empty hostname entry.`);
  }
  if (CONTROL_OR_WHITESPACE_RE.test(entry)) {
    throw new Error(`${envName} entries must not contain whitespace or control characters.`);
  }
  if (
    entry.includes("*") ||
    entry.includes("://") ||
    entry.includes("/") ||
    entry.includes("?") ||
    entry.includes("#") ||
    entry.includes("@")
  ) {
    throw new Error(
      `${envName} entries must be plain hostnames (no schemes, paths, queries, fragments, credentials, or wildcards).`
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(`http://${entry}`);
  } catch {
    throw new Error(`${envName} contains an invalid hostname entry.`);
  }

  if (parsed.port !== "") {
    throw new Error(`${envName} entries must not include ports.`);
  }
  if (parsed.pathname !== "/" || parsed.search !== "" || parsed.hash !== "") {
    throw new Error(`${envName} entries must be hostnames only.`);
  }

  const normalized = parsed.hostname.toLowerCase();
  if (normalized !== entry.toLowerCase()) {
    throw new Error(`${envName} contains an invalid hostname entry.`);
  }

  return normalized;
}

export function parseHostnameAllowlist(
  rawValue: string | undefined,
  envName: string,
  nodeEnv: McpEnv["nodeEnv"],
  devDefault: () => string[]
): readonly string[] {
  const trimmed = rawValue?.trim();
  if (!trimmed) {
    if (nodeEnv === "production") {
      throw new Error(`${envName} is required when NODE_ENV is production.`);
    }
    return Object.freeze([...devDefault()]);
  }

  const rawEntries = trimmed.split(",").map((part) => part.trim());
  const seen = new Set<string>();
  const hostnames: string[] = [];

  for (const rawEntry of rawEntries) {
    const normalized = parseHostnameEntry(rawEntry, envName);
    if (!seen.has(normalized)) {
      seen.add(normalized);
      hostnames.push(normalized);
    }
  }

  if (hostnames.length === 0) {
    throw new Error(`${envName} must contain at least one valid hostname.`);
  }

  return Object.freeze(hostnames);
}

export interface McpEnv {
  readonly nodeEnv: z.infer<typeof nodeEnvSchema>;
  readonly mcpPort: number;
  readonly mcpHost: string | undefined;
  readonly commerceApiUrl: string;
  readonly allowedHosts: readonly string[];
  readonly allowedOrigins: readonly string[];
}

function loadEnv(): McpEnv {
  const rawNodeEnv = process.env.NODE_ENV?.trim() || "development";
  const nodeEnvResult = nodeEnvSchema.safeParse(rawNodeEnv);
  if (!nodeEnvResult.success) {
    throw new Error("Invalid NODE_ENV. Expected development, test, or production.");
  }
  const nodeEnv = nodeEnvResult.data;

  const mcpPort = resolveMcpPort(process.env.MCP_PORT, process.env.PORT);

  const mcpHost = parseHostBind(process.env.MCP_HOST, nodeEnv);

  const rawCommerceApiUrl = process.env.COMMERCE_API_URL?.trim();
  let commerceApiUrl: string;
  if (!rawCommerceApiUrl) {
    if (nodeEnv === "production") {
      throw new Error("COMMERCE_API_URL is required when NODE_ENV is production.");
    }
    commerceApiUrl = "http://localhost:4000";
  } else {
    const urlResult = httpUrlSchema.safeParse(rawCommerceApiUrl);
    if (!urlResult.success) {
      throw new Error(urlResult.error.issues[0]?.message ?? "Invalid COMMERCE_API_URL.");
    }
    commerceApiUrl = urlResult.data;
  }

  const allowedHosts = parseHostnameAllowlist(
    process.env.MCP_ALLOWED_HOSTS,
    "MCP_ALLOWED_HOSTS",
    nodeEnv,
    localhostAllowedHostnames
  );

  const allowedOrigins = parseHostnameAllowlist(
    process.env.MCP_ALLOWED_ORIGINS,
    "MCP_ALLOWED_ORIGINS",
    nodeEnv,
    localhostAllowedOrigins
  );

  return {
    nodeEnv,
    mcpPort,
    mcpHost,
    commerceApiUrl,
    allowedHosts,
    allowedOrigins,
  };
}

export const env: McpEnv = loadEnv();
