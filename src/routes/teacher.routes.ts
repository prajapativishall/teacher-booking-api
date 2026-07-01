import { Router } from "express";
import { createTeacher } from "../controllers/teacher.controller";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

// Helper endpoint (not one of the 6 mandatory APIs) - needed so teachers
// can actually be seeded/tested since Create Session depends on one existing.
router.post("/", asyncHandler(createTeacher));

export default router;
