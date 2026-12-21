# TaskFlower

A job-hunt organiser: track applications on a pipeline board, plan your daily prep, get reminded before interviews, and keep your outreach messages ready to send.

## Features

- **Pipeline board.** Drag applications through *To apply → Applied → Shortlisted → Interviewing → Offer / Closed*. There are also company-grouped and table views, with filters for stage, referral and search.
- **Status fields.** Each application tracks applied, opening type, referral, shortlisted, interviews and result. The API enforces the pipeline order, so you can't be "interviewing" before you've applied.
- **Tasks.** Each task has a priority, tags and a due date, and can be linked to an application. Tasks are grouped into overdue, today, tomorrow and upcoming.
- **Dashboard.** Shows today's focus, upcoming interviews, your pipeline breakdown and your response rate.
- **Interview reminders.** Add an interview time to an application. A background worker emails you within 24 hours of the interview.
- **Company lookup.** Finds a company's logo and domain as you type. Logos come from Google's favicon service, and results are cached in Redis for a day.
- **Templates.** Referral requests, HR emails, follow-ups and more, with `{{placeholders}}` you fill in before copying.
- **Export.** Download the applications currently shown as a CSV or PDF.
- **Auth.** Email and password login using an httpOnly JWT cookie. Password reset works with a 6-digit emailed code, which is stored hashed, expires and allows only a few attempts.

## Stack

| Layer    | Choice |
|----------|--------|
| Frontend | React 19, Vite, Tailwind CSS v4, React Router, lucide icons, sonner toasts, jsPDF |
| Backend  | Node.js (22.9+), Express 5 |
| Database | MongoDB 7 (official `mongodb` driver) |
| Cache    | Redis 7: the applications list (5 min) and company lookups (24 h). If Redis goes down, requests are served from MongoDB until it's back |
| Queue    | RabbitMQ: emails (reset codes, interview reminders) are published to `taskflower.jobs` and processed by a consumer. Failures are retried with a growing delay, then parked in `taskflower.jobs.failed`. If RabbitMQ is down, emails are sent directly instead |
| Logos    | Google favicon service (`google.com/s2/favicons`) |
| Email    | Nodemailer over SMTP. Without SMTP configured, emails are printed to the server console |

## Run locally

You need Node.js 22.9+ and Docker.

```bash
# 0. MongoDB, Redis and RabbitMQ (from the project root)
docker compose up -d mongo redis rabbitmq

# 1. API (http://localhost:8001)
cd backend
npm install
npm run seed     # optional: demo account with sample data (login details in scripts/seed.js)
npm run dev

# 2. Web app (http://localhost:3000, proxies /api to the backend)
cd frontend
npm install
npm run dev
```

Copy `backend/.env.example` to `backend/.env`. Password-reset codes appear in the backend console unless SMTP is configured.

If the default ports (27017, 6379, 5672) are already taken on your machine, copy `.env.example` in the project root to `.env`, pick other ports there, and use the same ports in `backend/.env`.

The RabbitMQ dashboard is at http://localhost:15672 (user and password `taskflower`; change them with `RABBITMQ_USER` / `RABBITMQ_PASS`).

## Tests

```bash
cd backend && npm test
```

The tests need the Docker services running. They use a throwaway database and queue, which are deleted afterwards. They cover the MongoDB/Redis/RabbitMQ connections, auth (including the OTP reset flow), per-user data isolation, task and application CRUD, pipeline normalisation, cache invalidation, templates, company search and the reminder scheduler, and RabbitMQ retries.

## Production

The API serves the built frontend when `frontend/dist` exists, so it can run as a single process:

```bash
cd frontend && npm run build
cd ../backend && NODE_ENV=production JWT_SECRET=... npm start
```

Or run everything in Docker (the app, MongoDB, Redis and RabbitMQ):

```bash
JWT_SECRET=$(openssl rand -hex 32) docker compose --profile app up -d --build
```

## API

All endpoints are under `/api`. Everything except `auth` and `health` requires a session.

| Method | Path | |
|---|---|---|
| POST | `/auth/register`, `/auth/login`, `/auth/logout` | Session cookie auth |
| GET  | `/auth/me` | Current user |
| POST | `/auth/forgot-password`, `/auth/reset-password` | OTP reset |
| GET/POST | `/tasks` | List / create |
| PUT/DELETE | `/tasks/:id` | Update / delete |
| GET/POST | `/jobs` | List (cached) / create |
| PUT/DELETE | `/jobs/:id` | Update / delete |
| GET/POST | `/templates` (`?category=`) | List / create |
| GET/PUT/DELETE | `/templates/:id` | |
| POST | `/companies/search` | `{ company_name }` → logo and domain matches |
| GET | `/health` | Database, cache, mail and queue status |
