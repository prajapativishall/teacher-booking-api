# Teacher Session Booking API

REST API built with Node.js, TypeScript, Express.js, MongoDB and Mongoose for a platform
where users book sessions with teachers.

## Tech Stack
- Node.js + TypeScript
- Express.js
- MongoDB + Mongoose

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables**
   Copy `.env.example` to `.env` and adjust as needed:
   ```bash
   cp .env.example .env
   ```
   ```
   PORT=5000
   MONGODB_URI=mongodb://localhost:27017/teacher-booking
   NODE_ENV=development
   ```
   You need a running MongoDB instance (local install, Docker, or Atlas connection string).

3. **Run in development** (auto-restarts on file changes)
   ```bash
   npm run dev
   ```

4. **Build and run in production**
   ```bash
   npm run build
   npm start
   ```

Server starts at `http://localhost:5000`. Check `GET /health` to confirm it's up.

## Project Structure
```
src/
  config/db.ts              # MongoDB connection
  models/                   # Mongoose schemas: User, Teacher, Session
  controllers/               # Business logic per resource
  routes/                    # Express routers, mounted in app.ts
  middlewares/errorHandler.ts# Centralized error handling
  utils/ApiError.ts          # Custom error class
  utils/asyncHandler.ts      # Wraps async controllers to forward errors
  app.ts                     # Express app + middleware + route mounting
  server.ts                  # Entry point: loads env, connects DB, starts listening
```

## API Endpoints

| # | Method | Endpoint | Description |
|---|--------|----------|-------------|
| Helper | POST | `/teachers` | Create a teacher (needed to test session creation; not one of the 6 mandatory APIs) |
| 1 | POST | `/users` | Create a user |
| 2 | POST | `/sessions` | Create a session (default status AVAILABLE) |
| 3 | GET | `/sessions/available?dateTimestamp={ms}` | Available sessions for a date (Aggregation Pipeline) |
| 4 | POST | `/sessions/:id/book` | Book a session |
| 5 | PATCH | `/sessions/:id/complete` | Mark a booked session complete |
| 6 | GET | `/users/:id/sessions` | Upcoming + completed sessions for a user (Aggregation Pipeline) |

## Testing
Import `postman_collection.json` into Postman. Suggested order:
1. Create Teacher → copy `_id` into the `teacherId` collection variable
2. Create User → copy `_id` into `userId`
3. Create Session (using `teacherId`) → copy `_id` into `sessionId`
4. Check Available Sessions
5. Book Session (using `userId`, `sessionId`)
6. Mark Session Complete
7. Get User Session List

## Design Notes
- **Atomic booking/completion**: `findOneAndUpdate` with the required status as part of
  the query filter, so two simultaneous requests can't both "win" a race to book the
  same session.
- **Centralized error handling**: controllers just `throw new ApiError(...)`; a single
  middleware in `errorHandler.ts` maps errors (validation, duplicate key, cast errors,
  or unexpected ones) to consistent JSON responses and status codes.
- **Aggregation pipelines**: used for API 3 (available sessions by date, with a teacher
  `$lookup`) and API 6 (`$facet` to split a user's sessions into upcoming/completed in
  a single query).

See `LEARNING_NOTES.md` for a deeper explanation of each concept and design choice —
useful for interview prep.
