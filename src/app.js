import cors from "cors";
import express from "express";
import helmet from "helmet";
import morgan from "morgan";
import { env } from "./config/env.js";
import { healthCheck } from "./controllers/dashboard.controller.js";
import { authenticate } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/errorHandler.js";
import authRoutes from "./routes/auth.routes.js";
import dashboardRoutes from "./routes/dashboard.routes.js";
import entityRoutes from "./routes/entity.routes.js";
import syncRoutes from "./routes/sync.routes.js";
import workflowsRoutes from "./routes/workflows.routes.js";

const app = express();

const corsOptions = {
  origin: env.corsOrigin === "*" ? true : env.corsOrigin.split(",").map((s) => s.trim()),
  credentials: true,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization", "x-company-code", "x-sync-secret"],
};

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginOpenerPolicy: false,
  }),
);
app.use(cors(corsOptions));
app.options("*", cors(corsOptions));
app.use(express.json({ limit: "5mb" }));
app.use(morgan(env.nodeEnv === "production" ? "combined" : "dev"));
app.use(authenticate);

app.get("/health", healthCheck);

app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/:company/auth", authRoutes);
app.use("/api/v1/sync", syncRoutes);
app.use("/api/v1", dashboardRoutes);
app.use("/api/v1", workflowsRoutes);
app.use("/api/v1/:company/entities/:entity", entityRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
