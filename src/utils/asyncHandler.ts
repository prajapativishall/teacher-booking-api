import { Request, Response, NextFunction, RequestHandler } from "express";

/**
 * Wraps an async Express route handler so that any rejected promise (i.e. any thrown
 * error inside an async/await controller) is automatically forwarded to next(err),
 * which routes it into our centralized error handler.
 *
 * Without this, you'd need `try { ... } catch (err) { next(err) }` in every single
 * controller function. This is the standard pattern used across most production
 * Express + TypeScript codebases.
 *
 * Usage:
 *   router.post("/users", asyncHandler(createUser));
 */
export const asyncHandler =
  (fn: RequestHandler) =>
  (req: Request, res: Response, next: NextFunction): void => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
