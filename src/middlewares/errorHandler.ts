import { Request, Response, NextFunction } from "express";
import { ApiError } from "../utils/ApiError";

/**
 * Single place where ALL errors in the app end up.
 * Any `next(err)` call (including the ones automatically triggered by asyncHandler)
 * lands here because Express recognizes a 4-argument function as an error handler.
 *
 * This must be registered LAST in app.ts, after all routes.
 */
export const errorHandler = (
  err: unknown,
  req: Request,
  res: Response,
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  next: NextFunction
): void => {
  // 1. Our own thrown errors (ApiError) — expected, has a status code
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message,
    });
    return;
  }

  // 2. Mongoose validation errors (e.g. missing required field)
  if (err instanceof Error && err.name === "ValidationError") {
    res.status(400).json({
      success: false,
      message: err.message,
    });
    return;
  }

  // 3. Mongoose duplicate key error (e.g. unique email violated)
  if (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: number }).code === 11000
  ) {
    res.status(409).json({
      success: false,
      message: "Duplicate value: this record already exists (unique field conflict)",
    });
    return;
  }

  // 4. Mongoose "CastError" (e.g. malformed ObjectId in URL param)
  if (err instanceof Error && err.name === "CastError") {
    res.status(400).json({
      success: false,
      message: "Invalid ID format",
    });
    return;
  }

  // 5. Anything unexpected — log it fully for debugging, don't leak internals to client
  console.error("Unexpected error:", err);
  res.status(500).json({
    success: false,
    message: "Internal server error",
  });
};
