import { Request, Response } from "express";
import mongoose from "mongoose";
import { Session, SessionStatus } from "../models/Session";
import { Teacher } from "../models/Teacher";
import { User } from "../models/User";
import { ApiError } from "../utils/ApiError";

/**
 * API 2 - POST /sessions
 * Create a new session for a teacher. Default status AVAILABLE.
 * Validates: teacher exists, endTime > startTime.
 */
export const createSession = async (req: Request, res: Response): Promise<void> => {
  const { teacherId, startTime, endTime } = req.body;

  if (!teacherId || !startTime || !endTime) {
    throw new ApiError(400, "teacherId, startTime and endTime are required");
  }

  if (!mongoose.Types.ObjectId.isValid(teacherId)) {
    throw new ApiError(400, "Invalid teacherId");
  }

  const teacher = await Teacher.findById(teacherId);
  if (!teacher) {
    throw new ApiError(404, "Teacher not found");
  }

  const start = new Date(startTime);
  const end = new Date(endTime);

  if (isNaN(start.getTime()) || isNaN(end.getTime())) {
    throw new ApiError(400, "startTime and endTime must be valid dates");
  }

  if (end <= start) {
    throw new ApiError(400, "endTime must be greater than startTime");
  }

  const session = await Session.create({
    teacherId,
    startTime: start,
    endTime: end,
    status: SessionStatus.AVAILABLE,
  });

  res.status(201).json({
    success: true,
    message: "Session created successfully",
    data: session,
  });
};

/**
 * API 3 - GET /sessions/available?dateTimestamp={timestamp}
 * Return all AVAILABLE sessions for the supplied date.
 * MANDATORY: implemented via the Aggregation Pipeline.
 *
 * `dateTimestamp` is treated as milliseconds-since-epoch. We convert it to a
 * [startOfDay, endOfDay) UTC range and match any session whose startTime falls
 * within that day. (Interview note: in a real product you'd likely also accept
 * a timezone/offset param, since "today" differs by user location - see
 * LEARNING_NOTES.md "Possible Improvements".)
 */
export const getAvailableSessions = async (req: Request, res: Response): Promise<void> => {
  const { dateTimestamp } = req.query;

  if (!dateTimestamp || isNaN(Number(dateTimestamp))) {
    throw new ApiError(400, "Valid dateTimestamp query param is required");
  }

  const inputDate = new Date(Number(dateTimestamp));
  if (isNaN(inputDate.getTime())) {
    throw new ApiError(400, "Invalid dateTimestamp");
  }

  const startOfDay = new Date(
    Date.UTC(inputDate.getUTCFullYear(), inputDate.getUTCMonth(), inputDate.getUTCDate())
  );
  const endOfDay = new Date(
    Date.UTC(inputDate.getUTCFullYear(), inputDate.getUTCMonth(), inputDate.getUTCDate() + 1)
  );

  const sessions = await Session.aggregate([
    // Stage 1: filter to AVAILABLE sessions starting within the target day
    {
      $match: {
        status: SessionStatus.AVAILABLE,
        startTime: { $gte: startOfDay, $lt: endOfDay },
      },
    },
    // Stage 2: join teacher info so the client sees who's teaching
    {
      $lookup: {
        from: "teachers",
        localField: "teacherId",
        foreignField: "_id",
        as: "teacher",
      },
    },
    { $unwind: "$teacher" },

    // Stage 3: shape response
    {
      $project: {
        _id: 1,
        startTime: 1,
        endTime: 1,
        status: 1,
        "teacher._id": 1,
        "teacher.fullName": 1,
        "teacher.specialization": 1,
        "teacher.experience": 1,
      },
    },

    // Stage 4: soonest sessions first
    { $sort: { startTime: 1 } },
  ]);

  res.status(200).json({
    success: true,
    count: sessions.length,
    data: sessions,
  });
};

/**
 * API 4 - POST /sessions/:id/book
 * Rules: user must exist, session must exist, only AVAILABLE sessions can be booked,
 * a booked session cannot be booked again.
 *
 * IMPORTANT DESIGN CHOICE (good interview talking point - race conditions):
 * We do NOT do `find` then `save` in two separate steps. If two users hit "book"
 * on the same session at almost the same instant, a find-then-save approach could
 * let both requests pass the "is it AVAILABLE?" check before either write happens -
 * double-booking the same session.
 * Instead we use `findOneAndUpdate` with the AVAILABLE status as part of the QUERY
 * itself. MongoDB guarantees this find+update happens atomically, so only one of
 * the two concurrent requests can possibly match and win.
 */
export const bookSession = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;
  const { userId } = req.body;

  if (!userId) {
    throw new ApiError(400, "userId is required in request body");
  }
  if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(userId)) {
    throw new ApiError(400, "Invalid session ID or userId");
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  const sessionExists = await Session.findById(id);
  if (!sessionExists) {
    throw new ApiError(404, "Session not found");
  }

  // Atomic conditional update: only succeeds if status is still AVAILABLE at write time
  const updatedSession = await Session.findOneAndUpdate(
    { _id: id, status: SessionStatus.AVAILABLE },
    { $set: { status: SessionStatus.BOOKED, userId } },
    { new: true }
  );

  if (!updatedSession) {
    // We already know the session exists (checked above), so if we're here,
    // it must be because it's no longer AVAILABLE (already booked/completed).
    throw new ApiError(409, "Session is not available for booking");
  }

  res.status(200).json({
    success: true,
    message: "Session booked successfully",
    data: updatedSession,
  });
};

/**
 * API 5 - PATCH /sessions/:id/complete
 * Rules: session must exist, only BOOKED sessions can be completed.
 * Same atomic-update pattern as bookSession, for the same race-condition reasons.
 */
export const completeSession = async (req: Request, res: Response): Promise<void> => {
  const { id } = req.params;

  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError(400, "Invalid session ID");
  }

  const sessionExists = await Session.findById(id);
  if (!sessionExists) {
    throw new ApiError(404, "Session not found");
  }

  const updatedSession = await Session.findOneAndUpdate(
    { _id: id, status: SessionStatus.BOOKED },
    { $set: { status: SessionStatus.COMPLETED, completedAt: new Date() } },
    { new: true }
  );

  if (!updatedSession) {
    throw new ApiError(409, "Only BOOKED sessions can be marked as completed");
  }

  res.status(200).json({
    success: true,
    message: "Session marked as completed",
    data: updatedSession,
  });
};
