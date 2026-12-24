import "./config/env.js";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import restaurantRoutes from "./routes/restaurant.routes.js";
import menuRoutes from "./routes/menu.routes.js";
import dishRoutes from "./routes/dish.routes.js";
import authRoutes from "./routes/auth.routes.js";
import evalRoutes from "./routes/eval.routes.js";
import profileRoutes from "./routes/profile.routes.js";
import addressRoutes from "./routes/address.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import orderRoutes from "./routes/order.routes.js";
import assuranceRoutes from "./routes/assurance.routes.js";
import constraintLedgerRoutes from "./routes/constraint-ledger.routes.js";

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

// Authentication & evaluation routes
app.use("/api/auth", authRoutes);
app.use("/api/eval", evalRoutes);

// Protected user profile, address, cart & order routes
app.use("/api/profile", profileRoutes);
app.use("/api/addresses", addressRoutes);
app.use("/api/cart", cartRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/assurance", assuranceRoutes);
app.use("/api/constraints", constraintLedgerRoutes);

// Restaurant & menu routes
app.use("/api/restaurants", menuRoutes);
app.use("/api/restaurants", restaurantRoutes);

// Dish routes
app.use("/api/dishes", dishRoutes);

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
