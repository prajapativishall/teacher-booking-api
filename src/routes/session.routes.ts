import { Router } from "express";
import {
  createSession,
  getAvailableSessions,
  bookSession,
  completeSession,
} from "../controllers/session.controller";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

// NOTE: /available must be registered BEFORE any /:id route,
// otherwise Express would treat "available" as an :id param.
router.get("/available", asyncHandler(getAvailableSessions)); // API 3
router.post("/", asyncHandler(createSession)); // API 2
router.post("/:id/book", asyncHandler(bookSession)); // API 4
router.patch("/:id/complete", asyncHandler(completeSession)); // API 5

export default router;
