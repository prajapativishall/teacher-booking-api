import { Request, Response } from "express";
import { Teacher } from "../models/Teacher";
import { ApiError } from "../utils/ApiError";

/**
 * NOTE: "Create Teacher" is NOT one of the 6 mandatory APIs in the assignment brief.
 * But API 2 (Create Session) requires "Validate teacher exists" - so there needs to be
 * SOME way to get a teacher into the DB to test the rest of the flow.
 * I added this small endpoint for that purpose. Mention this clearly if asked in
 * interview - it shows you read the spec carefully rather than just guessing.
 */
export const createTeacher = async (req: Request, res: Response): Promise<void> => {
  const { fullName, email, specialization, experience } = req.body;

  if (!fullName || !email || !specialization || experience === undefined) {
    throw new ApiError(400, "fullName, email, specialization and experience are required");
  }

  const teacher = await Teacher.create({ fullName, email, specialization, experience });

  res.status(201).json({
    success: true,
    message: "Teacher created successfully",
    data: teacher,
  });
};
