# Learning Notes — Interview Prep

This file explains *why* the code is structured the way it is, so you can defend
every decision if asked. Read this after you've looked at the actual code, not
instead of it.

---

## 1. Why TypeScript over plain JavaScript?

- Catches bugs at compile time (e.g. passing a `string` where a `Date` is expected)
  instead of at runtime in production.
- Self-documenting: `interface ISession` tells you exactly what shape a session has
  without digging through the code.
- Better editor autocomplete, which matters a lot as a codebase grows.
- Trade-off to mention if asked: adds a build step (`tsc`) and a small learning curve,
  but for anything beyond a toy script the safety is worth it.

## 2. Project structure — why layered (routes → controllers → models)?

This is the standard MVC-ish layering for Express apps:
- **routes/** — only decide "which URL + method maps to which function." No logic.
- **controllers/** — the actual business logic (validation, calling the DB, shaping
  the response).
- **models/** — Mongoose schemas: the source of truth for what data looks like and
  what's required.

Why bother separating these? If you didn't, you'd end up with 200-line files mixing
routing, validation, and DB logic — hard to test, hard to read, hard to onboard a new
teammate onto. Separation of concerns is the reason every production Express app looks
like this.

## 3. `asyncHandler` — why not just try/catch in every controller?

Express (v4, which we use here) does **not** automatically catch errors thrown inside
an `async` function. If an `await` rejects inside a plain async route handler and you
don't catch it yourself, the request just hangs — no error response, no crash, just
silence. Two ways to fix this:
1. Add `try { ... } catch (err) { next(err) }` to every single controller. Repetitive
   and easy to forget.
2. Wrap every controller once in a higher-order function that does this for you.
   That's `asyncHandler`. It's a very common pattern — if you've seen `express-async-handler`
   on npm, this is the same idea, just hand-rolled so you understand exactly what it does.

(Note: Express 5, still in adoption, fixes this natively. Worth mentioning if asked
about version differences.)

## 4. Centralized error handling

Instead of each controller deciding its own status codes and JSON shape, every error
funnels into one Express error-handling middleware (`errorHandler.ts`, registered last
in `app.ts`). Benefits:
- Consistent response shape across the entire API (`{ success, message }`).
- One place to change the error format later — you don't hunt through 10 files.
- Distinguishes **operational errors** (bad input, not found, duplicate — expected,
  safe to show the message) from **unexpected errors** (a bug — logged, but the client
  just gets a generic "Internal server error" so we don't leak stack traces).

`ApiError` is a small custom `Error` subclass that just adds a `statusCode`. Controllers
do `throw new ApiError(404, "User not found")` and never touch `res` directly on the
error path — that's the error middleware's job.

## 5. Race conditions and atomic updates (Booking & Completing sessions)

This is probably the most interview-worthy detail in the whole project.

**The wrong way:**
```ts
const session = await Session.findById(id);
if (session.status !== "AVAILABLE") throw new ApiError(409, "not available");
session.status = "BOOKED";
session.userId = userId;
await session.save();
```
If two requests hit this at nearly the same millisecond, BOTH could read
`status: AVAILABLE` before either one writes. Both would then pass the check and both
would write — the second write wins, but the first user *thinks* they booked it too.
That's a double-booking bug, and it's exactly the kind of thing that's invisible in
manual testing but shows up in production under real concurrency.

**The right way (what this project does):**
```ts
const updated = await Session.findOneAndUpdate(
  { _id: id, status: "AVAILABLE" },   // condition is part of the query
  { $set: { status: "BOOKED", userId } },
  { new: true }
);
if (!updated) throw new ApiError(409, "Session is not available for booking");
```
MongoDB executes `findOneAndUpdate` as a single atomic operation. If two requests race,
only the request whose query still matches `status: AVAILABLE` at the moment MongoDB
processes it will succeed; the other gets `null` back because by the time it's
processed, the document no longer matches the filter. No manual locking needed — this
is basically "optimistic concurrency control" for free, courtesy of MongoDB's document-level
atomicity.

Same pattern is used for marking a session complete (only succeeds if status is still
`BOOKED`).

## 6. Aggregation Pipelines (API 3 and API 6 — the two mandatory ones)

An aggregation pipeline is a sequence of stages, each one transforming the data before
passing it to the next stage — think of it like `.filter().map().sort()` chained in
JavaScript, but running inside MongoDB itself instead of pulling all data into your app
first.

**API 3 — Available sessions for a date:**
```
$match  → filter to status=AVAILABLE and startTime within the given day
$lookup → join in the teacher document (like a SQL JOIN)
$unwind → $lookup returns an array; unwind flattens it since we know it's 1 teacher
$project→ pick only the fields the client needs
$sort   → soonest session first
```
Why aggregation instead of `Session.find(...).populate('teacherId')`? The assignment
explicitly mandates aggregation for this endpoint — but even without that requirement,
aggregation is the right call for anything with shaping (`$project`), joins across
collections (`$lookup`), and filtering combined in one DB round-trip, especially as
result sets grow. `.populate()` is fine for simple cases but does a separate query
under the hood.

**API 6 — User's upcoming + completed sessions:**
```
$match  → this user's sessions only
$lookup + $unwind → attach teacher info
$project→ shape output
$facet  → split into TWO arrays (upcoming, completed) in a single pipeline execution
```
`$facet` is the key concept here: it lets you run multiple independent sub-pipelines
against the *same* filtered/joined data set, in one query, instead of hitting the
database twice (once for upcoming, once for completed). That's the "aha" detail worth
mentioning if asked "why $facet?"

## 7. Environment variables

`PORT` and `MONGODB_URI` live in `.env` (loaded via `dotenv`), not hardcoded. This means:
- The same code runs against a local DB in development and a different DB (e.g. MongoDB
  Atlas) in production, without code changes.
- Secrets (like a DB connection string with a password) never get committed to git —
  `.env` is in `.gitignore`; only `.env.example` (with no real secrets) is committed.

## 8. Indexes

`email` on `User` and `Teacher` has a `unique: true` index — this is what actually
enforces "email must be unique" at the database level (not just app-level validation,
which could be bypassed under concurrent writes).

`Session` has two compound indexes:
- `{ status: 1, startTime: 1 }` — speeds up API 3's `$match` on status + date range.
- `{ userId: 1, status: 1 }` — speeds up API 6's `$match` on a specific user.

Worth mentioning: indexes speed up reads but slightly slow down writes and use extra
storage — you add them deliberately based on your actual query patterns, not on every
field.

## 9. Status codes used, and why

| Code | Meaning here |
|------|--------------|
| 200 | Successful GET/PATCH/POST that doesn't create a new resource (e.g. booking) |
| 201 | A new resource was created (user, teacher, session) |
| 400 | Bad request — missing/invalid input, invalid ObjectId, endTime <= startTime |
| 404 | Resource not found (user/teacher/session doesn't exist) |
| 409 | Conflict — session already booked / not in the right state to transition |
| 500 | Unexpected server error |

## 10. Possible Improvements (they WILL ask this)

Be ready to talk through these — showing you know the gaps is often more impressive
than pretending the code is "done":

1. **Input validation library** — right now validation is manual `if` checks in
   controllers. A schema validator like `zod` or `joi` (with a validation middleware)
   would centralize and strengthen this, and auto-generate clearer error messages.
2. **Authentication/authorization** — there's currently no auth. Any API 4 caller could
   book a session as any `userId`. In a real product you'd authenticate the caller
   (JWT/session) and derive `userId` from the token, not the request body.
3. **Pagination** — `GET /sessions/available` and `GET /users/:id/sessions` return
   everything that matches. At scale you'd add `limit`/`skip` or cursor-based pagination.
4. **Timezone handling** — API 3's date-range logic currently assumes UTC "day"
   boundaries. A real product would likely accept a timezone/offset so "today" matches
   the user's actual calendar day.
5. **Transactions** — each write here is a single document update, so MongoDB's
   per-document atomicity is enough. If a future feature touched multiple documents in
   one logical operation (e.g. booking deducts from a wallet balance in another
   collection), you'd wrap that in a MongoDB multi-document transaction.
6. **Testing** — no automated tests yet. Would add integration tests (e.g. with
   `jest` + `supertest` + `mongodb-memory-server`) covering the booking race condition,
   validation errors, and the aggregation outputs.
7. **Rate limiting & logging** — no request logging (`morgan`) or rate limiting
   (`express-rate-limit`) currently, both standard in production APIs.
8. **Docker** — a `Dockerfile` + `docker-compose.yml` (app + mongo) would make setup
   reproducible for anyone reviewing this.
9. **Soft cancellation** — there's no "cancel a booking" endpoint; a real platform
   would need one (with rules about how close to `startTime` cancellation is allowed).

## 11. Likely interview questions to rehearse

- "Walk me through what happens when two users try to book the same session at the
  same time." → Explain section 5 above.
- "Why aggregation pipeline instead of `.find()` + `.populate()`?" → Section 6.
- "How do you handle errors?" → Section 4.
- "How would you scale this?" → indexes (section 8), pagination, read replicas,
  caching available-sessions queries, horizontal scaling of the stateless Express layer.
- "What would you add with more time?" → Section 10.
