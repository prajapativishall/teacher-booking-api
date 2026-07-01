/**
 * Custom error class used everywhere in the app instead of throwing plain Errors.
 * Carries an HTTP status code so the centralized error handler knows what to send back.
 *
 * Why this exists:
 * Without it, every controller would need its own try/catch + res.status(...).json(...)
 * logic. Instead, controllers just `throw new ApiError(404, "User not found")` and the
 * errorHandler middleware (see middlewares/errorHandler.ts) takes care of the response.
 */
export class ApiError extends Error {
  public statusCode: number;
  public isOperational: boolean; // true = expected/handled error (bad input, not found, etc.)

  constructor(statusCode: number, message: string, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;

    // Maintains proper stack trace (V8 specific, but harmless elsewhere)
    Error.captureStackTrace(this, this.constructor);
  }
}
