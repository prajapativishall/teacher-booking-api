import express, { Application, Request, Response } from "express";
import cors from "cors";
import userRoutes from "./routes/user.routes";
import sessionRoutes from "./routes/session.routes";
import teacherRoutes from "./routes/teacher.routes";
import { errorHandler } from "./middlewares/errorHandler";
import { ApiError } from "./utils/ApiError";

const app: Application = express();

// ---- Global middleware ----
app.use(cors());
app.use(express.json());

// ---- Health check ----
app.get("/health", (_req: Request, res: Response) => {
  res.status(200).json({ success: true, message: "Server is healthy" });
});

// ---- Routes ----
app.use("/users", userRoutes);
app.use("/sessions", sessionRoutes);
app.use("/teachers", teacherRoutes); // helper, not a mandatory API

// ---- 404 handler for unmatched routes ----
app.use((req: Request, _res: Response) => {
  throw new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`);
});

// ---- Centralized error handler (MUST be registered last) ----
app.use(errorHandler);

export default app;
