import {
  defineRailway,
  github,
  preserve,
  project,
  service,
} from "railway/iac";

/**
 * Zuvi — Railway Infrastructure as Code (IaC) configuration.
 * Validated against official `railway@3.26.0` (`railway/iac`) TypeScript types
 * and runtime SDK evaluation in Phase 6.8.4.2.
 *
 * Deployment-stage prerequisites (NOT run during Phase 6.8.4.2):
 *   1. Install Railway CLI (>= 5.42.1) and `railway` package when ready to deploy.
 *   2. Link the Railway project (`railway link`).
 *   3. Run `railway config plan` and inspect the full remote diff BEFORE `railway config apply`.
 *   4. Set preserved secrets (`DATABASE_URL`, `AUTH_TOKEN_SECRET`, `GEMINI_API_KEY`)
 *      in the Railway dashboard — never commit real secret values here.
 *   5. Generate public HTTPS domains on `genie-web` and `mcp-server` (for remote
 *      MCP clients such as MCP Inspector; bearer authentication remains mandatory
 *      for every user-scoped tool). Keep `commerce-api` strictly private on
 *      Railway's WireGuard internal network.
 *
 * Single-instance note:
 *   All three services stay at `replicas: 1` because Genie Web's assistant
 *   session store (`session-store.ts`) and Commerce API's rate limiter
 *   (`rate-limit.middleware.ts`) use in-memory state.
 */
export default defineRailway((ctx) => {
  const isProduction = ctx.environment === "production";
  const nodeEnv = isProduction ? "production" : "development";
  const region = "asia-southeast1-eqsg3a"; // Singapore (co-located with Neon ap-southeast-1)

  // Private service: Express + Drizzle + OAE/OAP (no public domain required)
  const commerceApi = service("commerce-api", {
    source: github("kit29-25bad095/Zuvi", {
      branch: "main",
      rootDirectory: "/",
    }),
    build: {
      builder: "RAILPACK",
      buildCommand:
        "npm ci --include=dev && npm run build -w @zuvi/database && npm run build -w @zuvi/order-assurance && npm run build -w @zuvi/commerce-api",
      watchPatterns: [
        "/package.json",
        "/package-lock.json",
        "/packages/database/**",
        "/packages/order-assurance/**",
        "/services/commerce-api/**",
      ],
    },
    start: "node services/commerce-api/dist/index.js",
    healthcheck: "/health",
    healthcheckTimeout: 60,
    replicas: 1,
    deploy: {
      region,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 5,
    },
    env: {
      NODE_ENV: nodeEnv,
      PORT: "4000",
      DATABASE_URL: preserve(),
      AUTH_TOKEN_SECRET: preserve(),
      // Exact public HTTPS origin of genie-web (no trailing slash, no wildcards).
      // Ensure genie-web has a generated public domain before expecting this to resolve.
      ALLOWED_ORIGINS: "https://${{genie-web.RAILWAY_PUBLIC_DOMAIN}}",
      // Explicit bounded single-proxy hop count (never 'true').
      TRUST_PROXY: "1",
      // ENABLE_EVAL_TOKEN_API intentionally omitted (disabled by default in production -> 403).
    },
  });

  // Public remote Streamable HTTP MCP Server (keep commerce-api private).
  // Generate a public HTTPS domain on `mcp-server` in Railway dashboard so
  // `${{RAILWAY_PUBLIC_DOMAIN}}` resolves cleanly in MCP_ALLOWED_HOSTS.
  const mcpServer = service("mcp-server", {
    source: github("kit29-25bad095/Zuvi", {
      branch: "main",
      rootDirectory: "/",
    }),
    build: {
      builder: "RAILPACK",
      buildCommand: "npm ci --include=dev && npm run build -w @zuvi/mcp-server",
      watchPatterns: [
        "/package.json",
        "/package-lock.json",
        "/services/mcp-server/**",
      ],
    },
    start: "node services/mcp-server/dist/index.js",
    healthcheck: "/health",
    healthcheckTimeout: 60,
    replicas: 1,
    deploy: {
      region,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 5,
    },
    env: {
      NODE_ENV: nodeEnv,
      // Single source of truth: env.ts honors PORT when MCP_PORT is unset and fails fast on mismatch.
      PORT: "4100",
      // MCP_HOST intentionally unset in production so Node binds all interfaces (IPv4/IPv6 private mesh).
      COMMERCE_API_URL: `http://${commerceApi.env.RAILWAY_PRIVATE_DOMAIN}:${commerceApi.env.PORT}`,
      // Plain hostnames only (no schemes, ports, paths, or wildcards).
      // Allows internal genie-web calls and remote Streamable HTTP MCP clients once
      // mcp-server has a generated public domain in Railway.
      MCP_ALLOWED_HOSTS: "${{RAILWAY_PRIVATE_DOMAIN}},${{RAILWAY_PUBLIC_DOMAIN}}",
      // Server-to-server MCP clients omit Origin and pass; browser clients must match an explicit hostname.
      MCP_ALLOWED_ORIGINS: "${{genie-web.RAILWAY_PRIVATE_DOMAIN}}",
    },
  });

  // Public service: Next.js 15 Frontend + BFF + Server-Side Gemini Orchestrator
  const genieWeb = service("genie-web", {
    source: github("kit29-25bad095/Zuvi", {
      branch: "main",
      rootDirectory: "/",
    }),
    build: {
      builder: "RAILPACK",
      buildCommand: "npm ci --include=dev && npm run build -w @zuvi/genie-web",
      watchPatterns: [
        "/package.json",
        "/package-lock.json",
        "/apps/genie-web/**",
      ],
    },
    start: "npm run start -w @zuvi/genie-web",
    healthcheck: "/api/health",
    healthcheckTimeout: 60,
    replicas: 1,
    deploy: {
      region,
      restartPolicyType: "ON_FAILURE",
      restartPolicyMaxRetries: 5,
    },
    env: {
      NODE_ENV: nodeEnv,
      PORT: "3000",
      COMMERCE_API_URL: `http://${commerceApi.env.RAILWAY_PRIVATE_DOMAIN}:${commerceApi.env.PORT}`,
      MCP_SERVER_URL: `http://${mcpServer.env.RAILWAY_PRIVATE_DOMAIN}:${mcpServer.env.PORT}/mcp`,
      GEMINI_API_KEY: preserve(),
      GEMINI_MODEL: "gemini-3.5-flash-lite",
    },
  });

  return project("zuvi", {
    variables: {
      managed: true,
      ignore: ["RAILWAY_*"],
    },
    resources: [commerceApi, mcpServer, genieWeb],
  });
});
