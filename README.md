# EXETATEST

![alt text](EXETATEST.png)
**EXETATEST** is the backend API for an exam preparation platform built for students preparing for the **State Examination (Examen d'État)** in the **Democratic Republic of the Congo**. It powers a mobile app that helps students study, practice with quizzes, and prepare for one of the most important academic milestones in their lives.


The API is built with **NestJS** and **Sequelize**, designed to be fast, simple, and easy to learn from — making it both a real product and a teaching resource for developers who want to learn how to build a production-style backend feature by feature.

---

## Why This Project Matters

The State Examination is a defining moment for every Congolese student finishing secondary school. Passing it determines access to university, scholarships, and future career paths. Yet many students prepare with limited resources: outdated textbooks, scarce past papers, little access to structured practice, and almost no digital tools designed specifically for their curriculum.

EXETATEST exists to close that gap.

- **Accessibility first.** Many students study on low-end phones with unreliable internet. The API is built with offline sync support and aggressive caching so the app stays usable even with a weak connection.
- **Built around the real curriculum.** Subjects, courses, and questions are organized the way students actually encounter them in the DRC education system, not adapted from a foreign syllabus.
- **Free and open.** Quality exam prep shouldn't depend on what a family can afford. Keeping this project open source means schools, teachers, and independent developers across the country can build on it, host it, or extend it without barriers.
- **A tool for the community, not just a product.** Teachers can contribute questions and courses. Developers can contribute code. Former students who passed the exam can give back by improving the platform for the next generation.

In a country where access to quality educational technology is still rare, this project is an attempt to put a serious, well-built study tool directly in the hands of the students who need it most.

---

## What It Does

- Authenticated dashboards for both students and admins
- Quiz and test items (questions, courses, sections) organized by subject
- Custom test sets and invitations between users
- Profile management and admin-side content management
- Offline sync support so students can keep studying without a stable connection
- Passwordless OTP login via email — no passwords to forget or leak
- Google OAuth sign-in
- Host-led live quizzes with six-digit join codes, real-time Socket.IO updates, and leaderboards
- Cached, speed-optimized REST endpoints built for low-bandwidth environments

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | NestJS v10 |
| ORM | Sequelize v6 (sequelize-typescript) |
| Language | TypeScript v5 |
| Database | PostgreSQL |
| Auth | JWT + OTP (passwordless) |
| Email | Resend (default) + Nodemailer / SMTP fallback |
| Validation | class-validator / class-transformer |
| Config | @nestjs/config / dotenv |

---

## Project Structure

```
src/
  auth/          # OTP + JWT authentication
  email/         # Email service and templates
  models/        # Sequelize models
  users/         # User profiles
  item/          # Quiz items
  item-course/   # Courses linked to items
  item-question/ # Questions linked to items
  common/        # Guards, decorators, filters, interceptors
scripts/         # Seed scripts and SQL
```

Each feature module follows the same shape: `dto/`, `*.controller.ts`, `*.service.ts`, `*.module.ts`. Controllers handle routing only; business logic lives in services.

The database tables and schema migration are documented in
[docs/database-schema.md](./docs/database-schema.md).

### Live quizzes

Live quizzes are hosted over REST and delivered in real time through the
Socket.IO `/games` namespace. The Expo client implementation prompt, including
connection configuration, event names, payloads, and recovery behavior, is in
[docs/live-quiz-client-prompt.md](./docs/live-quiz-client-prompt.md). Configure
`FRONTEND_URL` and `WEB_URL` with the web client origins; the HTTP API and
Socket.IO server share the same allowed-origin list.

---

## Getting Started

### Prerequisites

- Node.js (LTS)
- PostgreSQL
- A Resend API key and verified sender domain for OTP emails

### Setup

```bash
git clone https://github.com/sofiatechnology/exetatest
cd exetatest
npm install
cp .env.example .env
```

Fill in your `.env` file with your database and email credentials, then run:

```bash
npm run start:dev
```

By default, the API is available at `http://localhost:9080`; set `PORT` to
change the port.

### Google sign-in and mobile sessions

For the existing browser OAuth flow, create a Google OAuth 2.0 Web client and
set its authorized redirect URI to `GOOGLE_REDIRECT_URI`. The Expo app can use
Google's native sign-in and send its **Google ID token** directly to the API;
it must not send a Google access token or embed a Google client secret.

Configure `GOOGLE_CLIENT_ID` (the web client used by the browser OAuth flow),
`GOOGLE_CLIENT_IDS` (optional audiences accepted by that code-exchange flow),
`GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, and `JWT_SECRET` on the backend.
If `GOOGLE_CLIENT_IDS` is omitted, `GOOGLE_CLIENT_ID` is used. For the direct
ID-token endpoint, configure `WEB_CLIENT_ID`, `ANDROID_CLIENT_ID`, and
`IOS_CLIENT_ID` with the corresponding platform client IDs. For local
development, use
`http://localhost:9080/api/auth/callback` as the Google redirect URI and
`http://localhost:8081` as `WEB_URL`. Register `http://localhost:9080` as an
authorized JavaScript origin and the backend callback as the authorized redirect
URI. Do not register the Expo web URL or app scheme with Google.

The Google ID-token endpoint is `POST /api/auth/google`:

```json
{ "idToken": "<google-id-token>", "platform": "ios" }
```

`platform` must be `web`, `android`, or `ios`. The backend uses that value to
verify the token against `WEB_CLIENT_ID`, `ANDROID_CLIENT_ID`, or `IOS_CLIENT_ID`
respectively. Configure all three IDs on the backend. The backend verifies the
token with Google's `google-auth-library`, including signature, issuer,
expiration, and audience; it requires a verified email and uses Google's stable
`sub` to find or link the app account. A successful response is:

```json
{
  "user": {
    "id": "app-user-id",
    "email": "student@example.com",
    "name": "Student Name",
    "avatar": "https://example.com/avatar.png"
  },
  "tokens": {
    "accessToken": "<app-access-token>",
    "accessTokenExpiresIn": 900,
    "refreshToken": "<app-refresh-token>"
  }
}
```

Send `Authorization: Bearer <accessToken>` on authenticated requests. Access
tokens expire after 900 seconds. Refresh tokens are opaque, stored hashed by the
backend, and expire after 30 days. `POST /api/auth/refresh` accepts
`{"refreshToken":"<app-refresh-token>"}` and rotates it: the submitted token is
revoked and must be replaced with the returned token. Reuse of a rotated,
expired, or revoked token returns 401. `POST /api/auth/logout` accepts the same
refresh-token body and revokes it; an access token already issued remains valid
until its 15-minute expiry. Store both tokens in secure device storage. Google
sign-in does not require OTP; the existing email OTP flow is separate and is
not part of sync.

The client creates a random `state` (and a PKCE S256 verifier/challenge when
available), then opens `GET /api/auth/authorize` with `redirect_uri` set to the
Expo web URL or app scheme, `state`, and the optional PKCE challenge. The backend
always sends `GOOGLE_REDIRECT_URI` to Google for authorization and token
exchange. Google returns to that backend callback, which validates its signed
state and redirects to the approved app URI with the authorization `code` and
original `state`. The client posts `code`, `platform`, and the optional
`code_verifier` to `POST /api/auth/token`. Both web and mobile clients receive a
Bearer JWT and must send it in the `Authorization` header. Use
`GET /api/auth/session` to restore the current session. Submit the refresh token
to `POST /api/auth/logout` to revoke it; an access token remains valid until it
expires. The existing OTP login flow is unchanged.

Swagger documents the full Google OAuth flow at `/api`.

### Offline sync

All sync calls require the app Bearer access token. A push accepts up to 100
changes in `POST /api/sync/push`. Currently, the supported entity is `answer`,
with `upsert` and `delete` operations. Upserts use
`data: {"selectedOption":"B"}`; deletes omit `data`. Each change requires a
unique `clientMutationId` (1–128 characters). Repeating the same mutation ID
with the same payload returns its original result; reusing it for a different
payload returns a conflict. The user ID always comes from the verified access
token; each user's answer IDs and stored records are isolated.

For optimistic concurrency, clients may send the last `serverRevision` as
`baseRevision`. If it does not match the current server revision, that change
returns `status: "conflict"` and the server's canonical answer where available.
If `baseRevision` is omitted, the server accepts the write as last-write-wins.
Accepted writes return the canonical server record and a monotonically
increasing server revision. Invalid changes return a per-change `invalid`
result; other changes in the batch are still processed.

`GET /api/sync/pull?cursor=<nextCursor>` returns server-side changes in revision
order, plus deletion tombstones in `deleted`. Cursors are signed, opaque, and
bound to the authenticated user; do not generate or edit them on the client.
Pull responses are paginated (100 events); pass `nextCursor` to continue.

Example requests (set tokens in your local shell; never commit them):

```sh
curl -X POST "$API_BASE/api/auth/google" \
  -H 'Content-Type: application/json' \
  -d "{\"idToken\":\"$GOOGLE_ID_TOKEN\",\"platform\":\"ios\"}"

curl -X POST "$API_BASE/api/sync/push" \
  -H "Authorization: Bearer $APP_ACCESS_TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"changes":[{"clientMutationId":"answer-change-123","entityType":"answer","entityId":"answer-id","operation":"upsert","data":{"selectedOption":"B"}}]}'

curl "$API_BASE/api/sync/pull?cursor=$SYNC_CURSOR" \
  -H "Authorization: Bearer $APP_ACCESS_TOKEN"

curl -X POST "$API_BASE/api/auth/refresh" \
  -H 'Content-Type: application/json' \
  -d "{\"refreshToken\":\"$APP_REFRESH_TOKEN\"}"

curl -X POST "$API_BASE/api/auth/logout" \
  -H 'Content-Type: application/json' \
  -d "{\"refreshToken\":\"$APP_REFRESH_TOKEN\"}"
```

Errors use `{ "error": { "code": "...", "message": "..." } }`. Internal server
errors return a generic message; Google ID tokens and refresh tokens are never
included in API responses.

### Running Tests

```bash
npm run lint
npm run build
```

---

## API Overview

| Method | Route | Description |
|---|---|---|
| POST | `/auth/otp/send` | Send a one-time login code by email |
| POST | `/auth/otp/verify` | Verify the code and receive a JWT |
| POST | `/auth/google` | Verify Google ID token and issue app access/refresh tokens |
| POST | `/auth/refresh` | Rotate app refresh token |
| POST | `/auth/logout` | Revoke refresh token |
| GET | `/auth/authorize` | Start Google OAuth sign-in |
| GET | `/auth/callback` | Forward Google's authorization code to the approved client callback |
| POST | `/auth/token` | Exchange the Google code for an EXETATEST session |
| GET | `/auth/session` | Restore the authenticated user session |
| GET | `/auth/profile` | Get the authenticated user's profile |
| GET | `/users/profile` | Get current user profile |
| PATCH | `/users/profile` | Update current user profile |
| POST | `/sync/push` | Push offline answer changes |
| GET | `/sync/pull` | Pull incremental answer changes and tombstones |

Swagger documentation is kept up to date with every change and is available at `/api` once the server is running.

---

## How to Contribute

This project grows through community effort, and contributions of every kind are welcome, not just code.

### Ways to Contribute

- **Code.** Fix bugs, build new features, improve performance, or help refactor existing modules. The codebase is intentionally kept simple and readable, so it's a good place to start even if you're early in your backend journey.
- **Exam content.** Teachers, tutors, and former students can contribute subjects, courses, and quiz questions that reflect the real State Examination curriculum.
- **Translations.** Help make the platform and its content accessible in more local languages.
- **Documentation.** Improve setup guides, write tutorials, or document features for other contributors.
- **Testing and feedback.** Try the app with real students, report bugs, and suggest improvements based on how it's actually used in the field.

### Contribution Workflow

1. Fork the repository.
2. Create a feature branch: `git checkout -b feature/your-feature-name`.
3. Follow the existing module pattern (`dto/`, controller, service, module) for any new feature.
4. Keep business logic in services, not controllers.
5. Run `npm run lint` and `npm run build` and fix any errors before opening a pull request.
6. Update Swagger docs for any endpoint you add or change.
7. Open a pull request describing what changed and why.

### Code Style

- Favor clarity over cleverness. This project is meant to be read and learned from.
- Avoid introducing new major dependencies without discussion — open an issue first if you think one is needed.
- Keep each endpoint minimal and fast; this app is used by students on low-end devices and slow connections.

### Reporting Issues

If you find a bug, have a feature request, or want to propose new exam content, please open an issue with as much detail as possible: what you expected, what happened instead, and steps to reproduce if relevant.

---

## License

This project is open source. See the `LICENSE` file for details.

---

## A Note to Contributors

If you're a student who once sat for the State Exam, a teacher who knows the curriculum inside out, or a developer who just wants to build something that matters, your contribution can directly help a student preparing for one of the biggest tests of their life. That's the whole point of this project.
