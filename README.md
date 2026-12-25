# EduLearn Server

Backend REST API for **EduLearn**, an e-learning platform with student, instructor, and admin roles. It serves the course catalog, authentication, enrollments and lesson progress, module quizzes, and server-issued completion certificates.

- **Live API:** https://edulearn-server-lr7v.onrender.com/api
- **Health check:** https://edulearn-server-lr7v.onrender.com/api/health
- **Live frontend:** https://edu-learn-virid.vercel.app
- **Frontend repository:** https://github.com/Cyber-Artisans/EduLearn

> The API runs on Render's free tier, which sleeps after a period of inactivity. The first request after a sleep can take roughly 30–60 seconds while the service wakes up.

## Tech stack

- **Runtime / framework:** Node.js, Express 5, TypeScript
- **Database:** MongoDB (MongoDB Atlas in production) via Mongoose
- **Authentication:** JWT bearer tokens (`jsonwebtoken`), passwords hashed with `bcryptjs`
- **Validation:** Zod (request bodies and environment variables)
- **Security / middleware:** Helmet, CORS restricted to the configured frontend origin(s), `express-rate-limit` on auth and certificate-verification endpoints, Morgan request logging
- **Lesson videos:** Cloudinary (optional — signed direct uploads from the browser; uploads are switched off when not configured)
- **Config:** `dotenv`

## API overview

All routes are mounted under `/api`. Authenticated routes expect an `Authorization: Bearer <token>` header, where the token is returned by the register/login endpoints. Role-restricted routes additionally require the listed role.

### Health

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/health` | Public | Service status, uptime, and database connection state |

### Auth — `/api/auth`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/auth/register` | Public, rate-limited | Create an account |
| POST | `/api/auth/login` | Public, rate-limited | Log in and receive a JWT |
| GET | `/api/auth/me` | Authenticated | Current user profile |
| PATCH | `/api/auth/password` | Authenticated | Change password (returns a fresh token; other sessions are signed out) |
| POST | `/api/auth/forgot-password` | Public, rate-limited | Request a password-reset email (always returns the same generic message) |
| POST | `/api/auth/reset-password` | Public, rate-limited | Reset password with the emailed token (single-use, 1-hour expiry; signs out all sessions) |

### Users — `/api/users`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| PATCH | `/api/users/me` | Authenticated | Update own profile |
| GET | `/api/users/me/wishlist` | Authenticated | Saved courses (`courseIds` + `courses`) |
| PUT | `/api/users/me/wishlist/:courseId` | Authenticated | Add a course to the wishlist |
| DELETE | `/api/users/me/wishlist/:courseId` | Authenticated | Remove a course from the wishlist |
| POST | `/api/users/me/wishlist/sync` | Authenticated | Merge locally saved course ids into the wishlist |

### Categories — `/api/categories`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/categories` | Public | List course categories |

### Instructors — `/api/instructors`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/instructors` | Public | Instructors with at least one published course, with real aggregates (published course count, students, rating + review count) |
| GET | `/api/instructors/:id` | Public | Instructor profile plus their published courses (404 until they publish one) |

### Courses — `/api/courses`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/courses` | Public | List published courses (search/filter/sort/paginate) |
| GET | `/api/courses/mine` | Instructor | Own courses, drafts included, each with its `status` |
| GET | `/api/courses/:idOrSlug` | Public (more detail when logged in) | Course detail |
| GET | `/api/courses/:idOrSlug/modules` | Public (more detail when logged in) | Course modules and lessons |
| POST | `/api/courses` | Instructor | Create a course — always starts as a **draft** |
| PATCH | `/api/courses/:id` | Instructor / admin | Update a course; send `{ "status": "published" }` to publish (requires at least one lesson, else 400) or `{ "status": "draft" }` to unpublish |
| DELETE | `/api/courses/:id` | Instructor / admin | Delete a course |
| PUT | `/api/courses/:id/modules` | Instructor / admin | Save the module/lesson structure (each lesson may carry a `videoUrl`: an https YouTube/Vimeo link or direct MP4/WebM link, `''` clears it, absent keeps it; plus `description` and `isPreview`) |
| GET | `/api/courses/:idOrSlug/reviews` | Public | Course reviews plus `{ average, count }` summary |
| POST | `/api/courses/:idOrSlug/reviews` | Authenticated, enrolled | Create or update own review (recomputes course rating) |
| POST | `/api/courses/:courseId/lessons/:lessonId/video/upload-signature` | Instructor / admin | Get a signed Cloudinary upload signature |
| POST | `/api/courses/:courseId/lessons/:lessonId/video/confirm` | Instructor / admin | Confirm a completed video upload |
| DELETE | `/api/courses/:courseId/lessons/:lessonId/video` | Instructor / admin | Remove a lesson video |
| GET | `/api/courses/:courseId/modules/:moduleId/quiz` | Instructor / admin | Quiz for editing |
| PUT | `/api/courses/:courseId/modules/:moduleId/quiz` | Instructor / admin | Create or update a module quiz |
| DELETE | `/api/courses/:courseId/modules/:moduleId/quiz` | Instructor / admin | Delete a module quiz |

#### Drafts and publishing

Every course has a `status` of `draft` or `published`. New instructor courses
always start as drafts, so nothing reaches the public catalog until the
instructor explicitly publishes it (`PATCH /api/courses/:id` with
`{ "status": "published" }`, which requires at least one lesson). Public
surfaces only ever show published courses: the catalog, course detail and
modules (drafts return 404, except to the owner previewing and to students who
already enrolled), category counts, `/api/stats`, featured reviews, wishlist
adds, enrollment, and review posting. Unpublishing (`{ "status": "draft" }`)
hides a course from the public again but does not revoke existing enrollments —
enrolled students keep player and quiz access. Removing every lesson from a
published course automatically returns it to draft. Seeded and pre-existing
courses are published (a missing `status` on an old document is repaired to
`published` on startup). The same published-only rule drives the public
instructor directory: `/api/instructors` and `/api/instructors/:id` only
include instructors with at least one published course, and their counts,
student totals, and ratings aggregate published courses only.

#### Lesson videos

A lesson's video comes from one of two slots. An instructor can upload a
file (signed direct-to-Cloudinary upload, MP4/WebM) or paste an external
link in the builder — an https YouTube or Vimeo URL, or a direct https
MP4/WebM link; anything else is rejected with a 400. The uploaded file takes
priority when both exist. Module responses report `videoSource`
(`upload`/`external`) and, to viewers allowed to watch, `externalVideoUrl`
(the pasted link, for the builder's edit field) alongside the playback
`videoUrl`; links are never revealed to viewers who may not watch the lesson
(owner, enrolled students, and anyone for free-preview lessons).

### Enrollments — `/api/enrollments`

All enrollment routes require authentication.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/enrollments/me` | Authenticated | My enrollments |
| POST | `/api/enrollments` | Authenticated | Enroll in a course |
| DELETE | `/api/enrollments/:courseId` | Authenticated | Unenroll |
| POST | `/api/enrollments/:courseId/lessons/:lessonId/complete` | Authenticated | Mark a lesson complete |
| DELETE | `/api/enrollments/:courseId/lessons/:lessonId/complete` | Authenticated | Mark a lesson incomplete |
| PUT | `/api/enrollments/:courseId/last-lesson` | Authenticated | Remember the last-viewed lesson |
| GET | `/api/enrollments/instructor` | Instructor | Students enrolled in my courses |

### Quizzes — `/api/quizzes`

All quiz routes require authentication.

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/quizzes/attempts/me` | Authenticated | My quiz attempts |
| GET | `/api/quizzes/:quizId` | Authenticated | Quiz for taking |
| POST | `/api/quizzes/:quizId/attempts` | Authenticated | Submit an attempt |

### Certificates — `/api/certificates`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/certificates/verify/:code` | Public, rate-limited | Verify a certificate by its code |
| GET | `/api/certificates/me` | Authenticated | My certificates |

### Reviews, stats & site content

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| GET | `/api/reviews/featured?limit=6` | Public | Highest-rated reviews across published courses, deduplicated by text and reviewer name (limit clamped to 1–12) |
| GET | `/api/stats` | Public | Platform totals: students, instructors, published courses, categories, enrollments, lessons completed, lessons available (published courses only), reviews |
| GET | `/api/content` | Public | Site content: `team` members and `faqs` (seeded automatically on startup) |

### EduLearn Assistant — `/api/assistant`

| Method | Path | Auth | Description |
| --- | --- | --- | --- |
| POST | `/api/assistant/chat` | Public, rate-limited | Chat with the EduLearn Assistant. Body: `{ message, history? }` (`history` items are `{ role: "user" \| "assistant", content }`). Returns `{ success: true, data: { reply, source, courses } }` where `source` is `"gemini"` or `"fallback"` and `courses` are the real published courses behind the reply. |

The assistant is grounded in the real published catalog (titles, exact prices, ratings, lesson counts, `/courses/<slug>` links) plus basic site facts — it never invents courses. With `GEMINI_API_KEY` set it answers via Gemini (trying `GEMINI_MODEL` if set, then `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-flash-latest`); without a key, or if Gemini fails, a built-in fallback answers from the same catalog (keyword/category/budget/level matching and common questions), so the endpoint keeps working either way. The key stays on the server and is never sent to the browser.

## Local setup

### Prerequisites

- Node.js (a current LTS) and npm
- A MongoDB database — a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster works, or a local MongoDB instance

### Steps

```bash
git clone https://github.com/Cyber-Artisans/EduLearn-Server.git
cd EduLearn-Server
npm ci
cp .env.example .env   # then fill in your own values
npm run dev
```

The API starts on `http://localhost:5000/api` by default (port from `PORT`), and `GET /api/health` reports the database connection state. On startup it logs whether Cloudinary video uploads are enabled.

### Environment variables

Copy `.env.example` to `.env` and set your own values. Never commit a real `.env`.

| Variable | Required | Purpose |
| --- | --- | --- |
| `NODE_ENV` | Optional (default `development`) | `development`, `production`, or `test` |
| `PORT` | Optional (default `5000`) | Port the API listens on |
| `MONGODB_URI` | **Required** | MongoDB connection string, e.g. `mongodb+srv://<user>:<password>@<cluster>.mongodb.net/edulearn?retryWrites=true&w=majority` |
| `CLIENT_URL` | Optional (default `http://localhost:5173`) | Frontend origin(s) allowed by CORS; separate several with commas |
| `JWT_SECRET` | **Required** (min. 32 characters) | Secret used to sign login tokens. Generate one with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `JWT_EXPIRES_IN_DAYS` | Optional (default `7`) | How long login tokens stay valid |
| `SEED_CONTENT_ON_START` | Optional (default `true`) | Seed missing site content/reviews on startup (insert-only); set to `false` to disable |
| `CLOUDINARY_CLOUD_NAME` | Optional | Cloudinary cloud name for lesson video uploads |
| `CLOUDINARY_API_KEY` | Optional | Cloudinary API key |
| `CLOUDINARY_API_SECRET` | Optional | Cloudinary API secret |
| `SMTP_HOST` | Optional | SMTP server for password-reset emails, e.g. `smtp.resend.com` |
| `SMTP_PORT` | Optional (default `587`) | SMTP port (`465` for implicit TLS, `587` for STARTTLS) |
| `SMTP_SECURE` | Optional | `true` for implicit TLS (port 465); defaults to true only on port 465 |
| `SMTP_USER` | Optional | SMTP username (provider-specific, see below) |
| `SMTP_PASS` | Optional | SMTP password / API key / app password |
| `EMAIL_FROM` | Optional | Sender for reset emails, e.g. `EduLearn <no-reply@yourdomain.com>` |
| `GEMINI_API_KEY` | Optional | Gemini API key for the EduLearn Assistant (free at https://aistudio.google.com/apikey); without it the assistant uses its catalog fallback |
| `GEMINI_MODEL` | Optional | Gemini model override for the assistant; defaults try `gemini-2.5-flash` first |

Without the three `CLOUDINARY_*` variables the API works normally, but lesson video uploads are switched off.

**Password-reset emails** need `SMTP_HOST` + `EMAIL_FROM` (plus `SMTP_USER`/`SMTP_PASS` for most providers). Until they are set, `POST /api/auth/forgot-password` still accepts requests and returns its generic message, but no email is sent and the server logs a warning. Provider examples (set these in Render → Environment for production):

| Provider | `SMTP_HOST` | `SMTP_PORT` | `SMTP_SECURE` | `SMTP_USER` | `SMTP_PASS` |
| --- | --- | --- | --- | --- | --- |
| Resend | `smtp.resend.com` | `465` | `true` | `resend` | your Resend API key |
| Brevo | `smtp-relay.brevo.com` | `587` | `false` | your Brevo login email | your Brevo SMTP key |
| Gmail | `smtp.gmail.com` | `465` | `true` | your Gmail address | a 16-character Gmail app password |

`EMAIL_FROM` must be an address the provider lets you send from (a verified domain for Resend/Brevo; your own address for Gmail). Reset links point at `${CLIENT_URL}/reset-password?token=…`, expire after 1 hour, work once, and resetting signs out all existing sessions. The server validates its environment on startup and exits with a clear error if a required variable is missing or invalid.

### Scripts

| Script | Description |
| --- | --- |
| `npm run dev` | Run the API in watch mode (`tsx watch src/server.ts`) |
| `npm run build` | Compile TypeScript to `dist/` |
| `npm start` | Run the compiled server (`node dist/server.js`) |
| `npm run typecheck` | Type-check without emitting |
| `npm run seed:users` | Seed demo user accounts |
| `npm run seed:content` | Seed catalog content (categories, instructors, courses, reviews, team, FAQs, …) — insert-only, production-safe |
| `npm run seed` | Run both seeds (users, then content) |

Seeding populates the database so the frontend has something to show. `seed:users` creates demo accounts with a known password and refuses to run in production — development only.

`seed:content` is insert-only and idempotent, so it is safe to run against the production database: it adds only what is missing (categories, instructors, courses, curricula, quizzes, reviews, team, FAQs) and never overwrites existing records — with two narrow exceptions, the seeded-data repairs described below. The reviewer accounts it creates (`reviewer1@edulearn.dev`, …) have random, unknown passwords and cannot be logged into. Re-running it creates no duplicates.

You normally don't need to run it manually: on startup the server seeds site content and reviews automatically if those collections are empty (disable with `SEED_CONTENT_ON_START=false`), so a fresh deploy populates itself. On every boot it also recomputes each course's `students`, `rating`, and `ratingCount` from the real enrollment and review documents, so displayed figures are never inflated seed numbers. The 12 seeded courses each have a subject-specific curriculum (4 modules, 12 lessons) whose lessons link real, embeddable YouTube videos from established educational channels, with each video's actual duration and the channel credited in the lesson description. These are third-party embeds — EduLearn does not host or own the videos — and the first two lessons of each course are free previews. It likewise repairs wrong seeded data in place: module quizzes still holding the old per-category seed questions (which asked e.g. React questions in the JavaScript course) are rewritten with subject-matched questions, and seeded lessons still pointing at the old ~10-second stock placeholder clip (with the old generic lesson titles) are upgraded to the curated real lesson videos above, with course totals recomputed. All repairs are idempotent, only touch exact legacy seed data (never instructor-edited quizzes, lessons, or uploaded videos), and a repair failure is logged without stopping the API.

## Deployment

Production runs on **Render** (free tier, Singapore region) with the database on **MongoDB Atlas**, deployed from the [`render.yaml`](render.yaml) Blueprint in this repository.

1. **Database:** create a MongoDB Atlas cluster and a database user, allow network access from Render, and copy the connection string.
2. **Service:** in the Render Dashboard, choose **New → Blueprint** and select this repository. Render reads `render.yaml`, which defines the build command (`npm ci && npm run build`), start command (`npm start`), health check path (`/api/health`), and environment variables.
3. **Environment variables on Render:**
   - `MONGODB_URI` — prompted for during Blueprint setup; paste the Atlas connection string.
   - `CLIENT_URL` — must equal the frontend origin exactly (`https://edu-learn-virid.vercel.app` in production), or the browser will block API calls via CORS. The Blueprint already sets this.
   - `JWT_SECRET` — generated automatically by the Blueprint (`generateValue`).
   - `NODE_ENV=production` and `JWT_EXPIRES_IN_DAYS=7` — set by the Blueprint.
   - `CLOUDINARY_*` — optional; add them in the Render dashboard to enable lesson video uploads.
4. **Verify:** open `https://edulearn-server-lr7v.onrender.com/api/health` — it should report `"database": "connected"`.

Notes:

- Render's free tier sleeps after inactivity, so the first request after a quiet period can take roughly 30–60 seconds.
- The frontend is a separate app deployed on Vercel — see the [EduLearn frontend repository](https://github.com/Cyber-Artisans/EduLearn) and the [live site](https://edu-learn-virid.vercel.app). If the frontend domain changes, update `CLIENT_URL` here to match the new origin exactly.
