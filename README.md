<div align="center">

# Steins;Gate: Reading Steiner

**An immersive full-stack simulation of the Future Gadget Lab.**
Send D-Mails to the past, shift world lines, chat in real time with other Lab Members and try not to get noticed by SERN.

[![Live Demo](https://img.shields.io/badge/live%20demo-online-00ff00?style=for-the-badge&logo=vercel&logoColor=black)](https://steinsgate-reading-steiner.vercel.app/)

![Next.js](https://img.shields.io/badge/Next.js_14-000000?style=flat-square&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=flat-square&logo=redis&logoColor=white)
![Socket.io](https://img.shields.io/badge/Socket.io-010101?style=flat-square&logo=socketdotio&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)

*El Psy Kongroo.*

</div>

---

## Live Demo

**https://steinsgate-reading-steiner.vercel.app/**

| | |
|---|---|
| **Email** | `demo@futuregadgetlab.jp` |
| **Password** | `LabGuest#2026` |

You can also create your own Lab Member from the **[ REGISTER ]** tab.

To see the real-time features, open the site in two windows (one of them private) and sign in with two different accounts.

> **About the free tier.** The demo runs entirely on free-tier services that go to sleep when nobody is using them:
> - The real-time server sleeps after about 15 minutes without traffic. The first visit after a pause may show the connection as offline for up to a minute while it wakes up. The chat keeps working in the meantime, only without live updates.
> - The database also scales to zero after a few minutes without queries and wakes up on the next request, so the first request after a pause can take a moment longer.

<!--
  Add screenshots here, for example:

  ![Landing page](docs/screenshots/landing.png)
  ![Dashboard](docs/screenshots/dashboard.png)
  ![World Lines](docs/screenshots/worldlines.png)
  ![Timeline](docs/screenshots/timeline.png)
  ![Lab Chat](docs/screenshots/chat.png)
-->

---

## About

Reading Steiner is a portfolio project that recreates the Future Gadget Lab from *Steins;Gate* as a working web application. Lab Members authenticate, send D-Mails that shift the world line divergence, explore a branching tree of world lines, follow the canon timeline, chat in real time, and unlock hidden content in a SERN terminal.

The goal was to practice a complete production-style stack: authentication, a relational database, a cache and pub/sub layer, rate limiting, a separate real-time server, a data-visualization UI and an immersive retro interface with CRT effects.

---

## Features

| Feature | Description |
|---|---|
| **Divergence Meter** | Starts at `0.571024%`. Every D-Mail shifts it by `+0.000337%`. The Steins;Gate world line sits at `1.048596%`. Updates live for every connected member. |
| **D-Mail** | Compose, send, receive and recall messages between Lab Members. Optional encryption and self-destruct flags, a divergence preview before sending, and a limit of 10 D-Mails per hour per member. |
| **World Lines** | Interactive D3 graph and list view of the Alpha attractor field, Steins;Gate and Beta attractor field. |
| **Timeline** | Zoomable D3 timeline of the canon events, with filters for canon and user-created events. |
| **Lab Chat** | Several channels with message history, replies, typing indicators and an online members list. Messages reach everyone in the channel in real time. |
| **Phone Microwave** | Animated microwave simulation with an operation log. Beware of SERN interference. |
| **SERN Terminal** | Hidden terminal protected by a passphrase, with commands like `whoami`, `divergence` and `access sern`. *Hint: the passphrase is the signature phrase of the series.* |
| **Profile and Achievements** | Divergence XP, levels, stats and achievements that unlock as you explore, such as *Organisation Infiltrated*. |
| **Authentication** | Registration and login with NextAuth (credentials), hashed passwords, JWT sessions and a route-guard middleware. |
| **Retro UI** | Green-on-black CRT look with scanlines, glitch text, boot sequence and Framer Motion animations. |

---

## Architecture

```mermaid
flowchart LR
  B[Browser]
  V["Vercel<br/>Next.js 14 · pages and REST API"]
  S["Render Web Service<br/>Socket.io server"]
  P[("Neon<br/>PostgreSQL")]
  R[("Render Key Value<br/>Redis · cache, rate limits, pub/sub")]

  B -->|HTTPS| V
  B <-->|WebSocket| S
  V --> P
  V -->|cache and publish| R
  R -->|subscribe| S
  S --> P
```

- **Next.js 14** (App Router) serves the pages and the REST API from a single codebase. It runs on Vercel.
- **PostgreSQL** (Neon, reached through its connection pooler) stores members, world lines, D-Mails, chat and achievements through **Prisma**.
- **Redis** caches API responses, counts requests for rate limiting, holds the live divergence value, and carries pub/sub messages between the API and the real-time server.
- **A separate Socket.io server** (Render) delivers chat messages, typing indicators, presence, divergence changes and D-Mail notifications to the browsers.
- **Zod** validates every request body and query string.
- **Middleware** checks the session and protects `/lab/*` and the private API routes.

### How a chat message travels

```mermaid
sequenceDiagram
  participant A as Member A
  participant API as Next.js API (Vercel)
  participant DB as PostgreSQL
  participant R as Redis pub/sub
  participant WS as Socket.io server (Render)
  participant B as Member B

  A->>API: POST /api/chat/rooms/:id/messages
  API->>DB: save the message
  API->>R: publish on channel:chat:<room>
  API-->>A: 201 with the message
  R-->>WS: message received
  WS-->>B: chat:message (to everyone in the room)
```

Sending goes through the REST API, so the chat keeps working even when the real-time server is asleep or offline. The real-time server only handles delivery.

### How the socket connection is authenticated

The NextAuth session cookie is `HttpOnly` and belongs to the web app's domain, so the browser cannot read it and it is never sent to the real-time server. Instead:

1. The browser asks `GET /api/socket-token` (it requires a logged-in session).
2. The API returns a token that is valid for **5 minutes**, signed with `JWT_SECRET` and carrying only the member identity.
3. The browser sends that token when it connects, and the socket server verifies it. A fresh token is requested on every connection and reconnection.

Each member also joins a personal room, so a D-Mail notification reaches only its recipient.

### Real-time events

| Event | Direction | Purpose |
|---|---|---|
| `chat:message` | server → client | New chat message in a room |
| `chat:typing` | both | Typing indicators |
| `presence:list`, `presence:join`, `presence:leave` | server → client | Who is online |
| `divergence:update` | server → client | The divergence meter changed |
| `dmail:received` | server → client | A D-Mail arrived for you |
| `sern:alert`, `system:announcement` | server → client | Global alerts and announcements |

---

## Tech Stack

| Layer | Technologies |
|---|---|
| Framework | Next.js 14 (App Router), React 18, TypeScript |
| Styling and UI | Tailwind CSS, Radix UI, Framer Motion, Lucide icons |
| Data visualization | D3.js |
| Forms and validation | React Hook Form, Zod |
| Auth | NextAuth.js, bcrypt, JWT |
| Database | PostgreSQL, Prisma ORM |
| Cache and pub/sub | Redis (ioredis) |
| Real-time | Socket.io |
| Infrastructure | Docker and Docker Compose, GitHub Actions CI, Vercel, Neon, Render |

---

## Project Structure

```
.
├── prisma/
│   ├── schema.prisma          # Data model
│   └── seed.ts                # World lines, Lab Members, achievements, chat rooms
├── src/
│   ├── app/
│   │   ├── page.tsx           # Landing page (boot sequence + Divergence Meter)
│   │   ├── auth/              # Login and registration
│   │   ├── lab/               # Authenticated area (shared sidebar layout)
│   │   │   ├── dmail/
│   │   │   ├── worldlines/
│   │   │   ├── timeline/
│   │   │   ├── chat/
│   │   │   ├── microwave/
│   │   │   ├── terminal/
│   │   │   └── profile/
│   │   └── api/               # Route handlers
│   ├── components/            # UI and feature components
│   ├── hooks/                 # useDMail, useDivergence, useSocket
│   ├── lib/                   # db, redis, auth, socket client, utils
│   ├── server/                # Standalone Socket.io server
│   └── constants/ and types/
├── middleware.ts              # Route guard and security headers
├── docker-compose.yml
├── Dockerfile                 # Builds the Next.js app
└── .github/workflows/ci.yml
```

---

## API Overview

| Route | Purpose |
|---|---|
| `POST /api/auth/register` | Create a Lab Member |
| `GET, POST /api/dmail` | List and send D-Mails |
| `GET /api/dmail/[id]` | D-Mail details |
| `POST /api/dmail/[id]/recall` | Recall a sent D-Mail |
| `GET, POST /api/worldlines` | List world lines, create one (admin only) |
| `GET /api/members`, `GET, PATCH /api/members/[id]` | Lab Members and profiles |
| `GET /api/members/[id]/achievements`, `GET /api/members/me/stats` | Achievements and stats |
| `GET /api/chat/rooms` | Chat channels |
| `GET, POST /api/chat/rooms/[id]/messages` | Message history and sending (30 messages per minute) |
| `GET /api/divergence` | Current divergence value |
| `GET /api/timeline/events` | Timeline events |
| `GET /api/socket-token` | Short-lived token for the real-time connection |
| `GET /api/status` | Health check: database and Redis latency |

All routes except authentication and status require a valid session.

---

## Getting Started

### Prerequisites

- Node.js 20 or newer
- Docker Desktop (runs PostgreSQL and Redis locally)
- Git

### Setup

```bash
# 1. Clone the repository
git clone https://github.com/NilmarAxe/steinsgate-reading-steiner.git
cd steinsgate-reading-steiner

# 2. Install dependencies
npm install

# 3. Create your environment file
cp .env.example .env
# Edit .env and generate your own secrets (see the comments inside the file)

# 4. Start PostgreSQL and Redis
docker-compose up postgres redis -d

# 5. Create the tables and seed the initial data
npm run db:migrate
npm run db:seed

# 6. Run the web app
npm run dev
```

Open **http://localhost:3000**.

### Real-time server (optional locally)

The chat and the notifications are delivered by a separate process. Without it the app works normally, but the connection indicator stays offline and chat messages only show up after a reload. In a second terminal:

```bash
npx tsx --env-file=.env src/server/index.ts
```

It listens on port `3001`. The Dockerfile in this repository builds only the Next.js app, so the real-time server always runs as its own process.

### Seed data

The seed creates the 8 canon Lab Members (`member001@futuregadgetlab.jp` to `member008@futuregadgetlab.jp`), 4 world lines, 13 achievements and 3 chat rooms. Check `prisma/seed.ts` for the credentials.

### Useful commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run type-check` | Run the TypeScript checker on the whole project |
| `npm run start:socket` | Start the real-time server (reads variables from the environment) |
| `npm run db:migrate` | Apply Prisma migrations in development |
| `npm run db:migrate:deploy` | Apply existing migrations (production) |
| `npm run db:seed` | Seed the database |

> Tip for Windows: if PowerShell blocks npm scripts, run the commands from CMD or Git Bash.

### Environment variables

Everything is documented in [`.env.example`](.env.example). The essentials are `DATABASE_URL`, `DATABASE_DIRECT_URL`, `REDIS_URL`, `NEXTAUTH_SECRET`, `NEXTAUTH_URL` and `JWT_SECRET`. Generate secrets with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

---

## Deployment

The live demo uses four services:

| Service | Role |
|---|---|
| **Vercel** | The Next.js app (pages and API) |
| **Neon** | PostgreSQL |
| **Render Key Value** | Redis |
| **Render Web Service** | The Socket.io server |

### Database

Neon gives two connection strings for the same database. Use each one exactly as the Neon dashboard shows it:

| Variable | Connection string |
|---|---|
| `DATABASE_URL` | The **pooled** string (the host contains `-pooler`), used by the app at runtime |
| `DATABASE_DIRECT_URL` | The **direct** string (no `-pooler`), used by Prisma migrations |

Create the tables and the seed data once, with both variables pointing at the Neon database:

```bash
npx prisma migrate deploy
npm run db:seed
```

> On Windows CMD, wrap the value in quotes when you set the variable (`set "DATABASE_URL=..."`). The `&` inside the connection string would otherwise be read as a command separator.

### Vercel

Import the repository and set the environment variables from `.env.example`. Two of them matter for the real-time features:

| Variable | Value |
|---|---|
| `JWT_SECRET` | The same value used on the real-time server |
| `NEXT_PUBLIC_SOCKET_URL` | The public URL of the Render Web Service (no trailing slash) |

`NEXT_PUBLIC_` variables are baked in at build time, so redeploy after changing them.

### Real-time server (Render Web Service)

| Setting | Value |
|---|---|
| Runtime | Node |
| Build command | `npm install --include=dev` |
| Start command | `npm run start:socket` |
| Health check path | `/health` |

Environment variables: `DATABASE_URL`, `DATABASE_DIRECT_URL`, `REDIS_URL`, `JWT_SECRET`, `NEXT_PUBLIC_APP_URL` (the exact URL of the web app, used for CORS), `NODE_ENV=production` and `REDIS_RETRY_FOREVER=true`. Render injects `PORT` by itself. The database and Redis values are the same as on Vercel.

### Free-tier behavior

- The Neon database scales to zero after a few minutes without queries and wakes up by itself on the next request, so nothing needs to be restored by hand.
- The free plan includes a monthly allowance of compute hours. For that reason, do not point an uptime monitor at an endpoint that queries the database, because it would keep the database awake all day.
- The real-time server sleeps on Render's free plan and wakes up when the browser connects.

### Troubleshooting

| Symptom | Likely cause |
|---|---|
| Connection indicator stays offline | The real-time server is asleep (wait a minute), or `NEXT_PUBLIC_SOCKET_URL` was not set before the last build |
| Browser console shows a CORS error | `NEXT_PUBLIC_APP_URL` on the real-time server does not match the web app URL exactly |
| Server log shows `AUTH_INVALID` | `JWT_SECRET` differs between Vercel and the real-time server |
| Connected, but "0 online" | The real-time server cannot reach the database. Check `DATABASE_URL` and `DATABASE_DIRECT_URL` on that service (same values as on Vercel) |
| First request after a pause is slow | The database and the real-time server were asleep and need a moment to wake up |
| Login fails with a missing-table error | The migrations were never applied to that database |

---

## License

MIT. See [LICENSE](LICENSE).

---

## Disclaimer

This is a non-commercial fan project made for learning and portfolio purposes. *Steins;Gate* and all related characters and names belong to their respective owners (5pb. / Nitroplus). This project is not affiliated with or endorsed by them.

---

## Author

**Nilmar Machado**
GitHub: [@NilmarAxe](https://github.com/NilmarAxe)

<div align="center">

*Tuturu~ El Psy Kongroo.*

</div>
