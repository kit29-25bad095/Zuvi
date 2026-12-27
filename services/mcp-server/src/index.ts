import { createMcpHandler } from "@modelcontextprotocol/server";
import express, { type ErrorRequestHandler } from "express";
import { env } from "./config/env.js";
import {
  createExpressMcpAdapter,
  createHostOriginValidationMiddleware,
  sanitizeLogMessage,
} from "./http/node-adapter.js";
import { createZuviMcpServer, MCP_SERVER_NAME } from "./server/create-server.js";

const MAX_REQUEST_BODY_BYTES = 4 * 1024 * 1024;
const SHUTDOWN_TIMEOUT_MS = 10_000;

const mcpHandler = createMcpHandler(createZuviMcpServer, {
  legacy: "stateless",
  maxRequestBodySize: MAX_REQUEST_BODY_BYTES,
  onerror: (error) => {
    console.error(`[${MCP_SERVER_NAME}] MCP handler error: ${sanitizeLogMessage(error)}`);
  },
});

const app = express();
app.disable("x-powered-by");

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    service: MCP_SERVER_NAME,
  });
});

const hostOriginValidation = createHostOriginValidationMiddleware(
  env.allowedHosts,
  env.allowedOrigins
);
const mcpJsonParser = express.json({ limit: MAX_REQUEST_BODY_BYTES });

const mcpBodyErrorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }

  const errorObj =
    typeof err === "object" && err !== null
      ? (err as { status?: unknown; statusCode?: unknown; type?: unknown })
      : {};
  const status =
    typeof errorObj.status === "number"
      ? errorObj.status
      : typeof errorObj.statusCode === "number"
        ? errorObj.statusCode
        : undefined;
  const type = typeof errorObj.type === "string" ? errorObj.type : undefined;

  if (type === "entity.too.large" || status === 413) {
    res.status(413).json({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: `Payload Too Large: Request body must not exceed ${MAX_REQUEST_BODY_BYTES} bytes`,
      },
      id: null,
    });
    return;
  }

  if (
    type === "entity.parse.failed" ||
    (err instanceof SyntaxError && status === 400 && "body" in err)
  ) {
    res.status(400).json({
      jsonrpc: "2.0",
      error: {
        code: -32700,
        message: "Parse error: Invalid JSON",
      },
      id: null,
    });
    return;
  }

  if (
    type === "encoding.unsupported" ||
    type === "charset.unsupported" ||
    status === 415
  ) {
    res.status(415).json({
      jsonrpc: "2.0",
      error: {
        code: -32000,
        message: "Unsupported Media Type or Content-Encoding",
      },
      id: null,
    });
    return;
  }

  if (type === "request.aborted") {
    if (!res.destroyed && !res.writableEnded) {
      res.status(400).json({
        jsonrpc: "2.0",
        error: {
          code: -32700,
          message: "Parse error: Request aborted",
        },
        id: null,
      });
    }
    return;
  }

  console.error(`[${MCP_SERVER_NAME}] MCP request error: ${sanitizeLogMessage(err)}`);
  res.status(500).json({
    jsonrpc: "2.0",
    error: {
      code: -32603,
      message: "Internal server error",
    },
    id: null,
  });
};

// Middleware order: Host/Origin validation -> JSON parser (4 MiB) -> MCP adapter.
app.all(
  "/mcp",
  hostOriginValidation,
  mcpJsonParser,
  createExpressMcpAdapter(mcpHandler)
);
app.use("/mcp", mcpBodyErrorHandler);

const onListening = (): void => {
  const bindTarget = env.mcpHost ? `${env.mcpHost}:${env.mcpPort}` : `port ${env.mcpPort}`;
  console.log(`${MCP_SERVER_NAME} listening on ${bindTarget}`);
};

const httpServer = env.mcpHost
  ? app.listen(env.mcpPort, env.mcpHost, onListening)
  : app.listen(env.mcpPort, onListening);

httpServer.on("error", (error) => {
  console.error(`[${MCP_SERVER_NAME}] HTTP server error: ${sanitizeLogMessage(error)}`);
  process.exit(1);
});

let shuttingDown = false;

async function shutdown(signal: string): Promise<void> {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  console.log(`${MCP_SERVER_NAME} received ${signal}; shutting down...`);

  const forceExitTimer = setTimeout(() => {
    console.error(`[${MCP_SERVER_NAME}] shutdown timed out; forcing connection close.`);
    httpServer.closeAllConnections();
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);
  forceExitTimer.unref();

  try {
    // Stop accepting new connections, abort in-flight MCP exchanges, then close idle sockets.
    const serverClosePromise = new Promise<void>((resolve, reject) => {
      httpServer.close((err) => {
        if (err) {
          reject(err);
          return;
        }
        resolve();
      });
    });

    const [handlerResult, serverResult] = await Promise.allSettled([
      mcpHandler.close(),
      (async () => {
        httpServer.closeIdleConnections();
        await serverClosePromise;
      })(),
    ]);

    if (handlerResult.status === "rejected") {
      throw handlerResult.reason;
    }
    if (serverResult.status === "rejected") {
      throw serverResult.reason;
    }

    clearTimeout(forceExitTimer);
    process.exit(0);
  } catch (error) {
    clearTimeout(forceExitTimer);
    console.error(`[${MCP_SERVER_NAME}] shutdown error: ${sanitizeLogMessage(error)}`);
    process.exit(1);
  }
}

process.on("SIGINT", () => {
  void shutdown("SIGINT");
});

process.on("SIGTERM", () => {
  void shutdown("SIGTERM");
});
