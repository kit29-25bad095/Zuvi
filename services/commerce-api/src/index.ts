import "./config/env.js";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import restaurantRoutes from "./routes/restaurant.routes.js";

const app = express();
const PORT = Number(process.env.PORT) || 4000;

app.use(cors());
app.use(express.json());

// Health check
app.get("/health", (_req, res) => {
  res.json({
    status: "ok",
    service: "Zuvi Commerce API",
    message: "Commerce API is running successfully",
  });
});

// Restaurant routes
app.use("/api/restaurants", restaurantRoutes);

// 404 handler for unknown routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: "NOT_FOUND",
    message: `Route ${req.method} ${req.path} not found`,
  });
});

// Global error handler
app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as { status?: number }).status === 400
  ) {
    res.status(400).json({
      success: false,
      error: "INVALID_JSON",
      message: "Request body contains invalid JSON",
    });
    return;
  }

  console.error("Unhandled API error:", err);
  res.status(500).json({
    success: false,
    error: "INTERNAL_ERROR",
    message: "An unexpected error occurred",
  });
});

app.listen(PORT, () => {
  console.log(`Zuvi Commerce API running at http://localhost:${PORT}`);
});
