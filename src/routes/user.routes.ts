import { Router } from "express";
import { createUser, getUserSessions } from "../controllers/user.controller";
import { asyncHandler } from "../utils/asyncHandler";

const router = Router();

router.post("/", asyncHandler(createUser)); // API 1
router.get("/:id/sessions", asyncHandler(getUserSessions)); // API 6

export default router;
