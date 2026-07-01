import { Request, Response } from "express";
import mongoose from "mongoose";
import { User } from "../models/User";
import { Session, SessionStatus } from "../models/Session";
import { ApiError } from "../utils/ApiError";

/**
 * API 1 - POST /users
 * Create a new user. Email must be unique.
 * The uniqueness itself is enforced by the schema's `unique: true` index (see User.ts).
 * If violated, MongoDB throws a duplicate key error (code 11000), which our
 * centralized errorHandler translates into a clean 409 response.
 */
export const createUser = async (req: Request, res: Response): Promise<void> => {
  const { fullName, email, phone } = req.body;

  if (!fullName || !email || !phone) {
    throw new ApiError(400, "fullName, email and phone are required");
  }

  const user = await User.create({ fullName, email, phone });

  res.status(201).json({
    success: true,
    message: "User created successfully",
    data: user,
  });
};

/**
 * API 6 - GET /users/:id/sessions
 * Return all sessions for the user, split into Upcoming and Completed.
 * MANDATORY: implemented via the Aggregation Pipeline.
 *
 * Design decisions (good interview talking points):
 * - "Upcoming" = status BOOKED (the user booked it, hasn't happened/been marked complete yet)
 * - "Completed" = status COMPLETED
 * - We use $facet to compute BOTH groups in a single pipeline / single DB round-trip,
 *   instead of running two separate queries.
 * - We $lookup the teacher's basic info so the frontend doesn't need a second call
 *   per session to know who's teaching it.
 * - We sort upcoming sessions ascending (soonest first) and completed sessions
 *   descending (most recently completed first) - that's the natural UX for each list.
 */
export const getUserSessions = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid user ID");
  }

  const user = await User.findById(id);
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const userId = new mongoose.Types.ObjectId(id);

  const result = await Session.aggregate([
    // Stage 1: only this user's sessions
    { $match: { userId } },

    // Stage 2: attach teacher details (join, similar to SQL JOIN)
    {
      $lookup: {
        from: "teachers",
        localField: "teacherId",
        foreignField: "_id",
        as: "teacher",
      },
    },
    // $lookup always returns an array; we know there's exactly one teacher, so unwrap it
    { $unwind: "$teacher" },

    // Stage 3: shape the output, only keep fields the client actually needs
    {
      $project: {
        _id: 1,
        startTime: 1,
        endTime: 1,
        status: 1,
        completedAt: 1,
        "teacher._id": 1,
        "teacher.fullName": 1,
        "teacher.specialization": 1,
      },
    },

    // Stage 4: split into two arrays in a single pass over the data
    {
      $facet: {
        upcoming: [
          { $match: { status: SessionStatus.BOOKED } },
          { $sort: { startTime: 1 } },
        ],
        completed: [
          { $match: { status: SessionStatus.COMPLETED } },
          { $sort: { completedAt: -1 } },
        ],
      },
    },
  ]);

  // $facet always returns an array with exactly one document containing both keys
  const { upcoming = [], completed = [] } = result[0] || {};

  res.status(200).json({
    success: true,
    data: {
      upcomingSessions: upcoming,
      completedSessions: completed,
    },
  });
};
