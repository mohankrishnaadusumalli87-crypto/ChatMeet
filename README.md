# ChatMatch — Anonymous 1-to-1 Random Stranger Chat

ChatMatch is a full-stack anonymous 1-to-1 text chat platform built with React, Tailwind CSS, Express, Socket.IO, PostgreSQL, and Drizzle ORM. It enforces strict mutual gender matching, anonymous guest sessions, real-time safety moderation, bilingual English/Telugu UI, light/dark themes, and a protected Admin Moderation Dashboard.

---

## Core Features

- **Strict Mutual Gender Matchmaking**:
  - Three isolated FIFO queues: `maleQueue`, `femaleQueue`, `otherQueue`.
  - Background worker pairs users every 1.5 seconds:
    - Male ↔ Female only
    - Other ↔ Other only
  - Prevents immediate re-matching and excludes blocked pairs permanently.
- **Zero-Login Anonymous Guest Sessions**:
  - No email, phone number, OTP, or social login required for users.
  - Secure random guest tokens hashed with SHA-256 and issued via `HttpOnly; Secure; SameSite=None; Partitioned` cookies.
  - Guest IDs remain strictly internal and are never exposed to chat partners.
  - Includes a one-click **Delete my data** action.
- **Minimal 18+ Setup**:
  - Gender selection (`Male` / `Female` / `Other`), mandatory `18+` confirmation, optional nickname (defaults to `Guest_XXXX`), and optional interests.
- **Real-Time Socket.IO Chat & Safety**:
  - Live typing indicators, online/offline disconnect detection, profanity/spam-link/UPI-solicitation filter, sliding-window rate limiting, and report auto-escalation.
  - One-click **End Chat**, **Next Match**, **Report User** (8 categories), and **Block User**.
- **Protected Admin Console (`/admin/login`, `/admin`)**:
  - Supports email/password login (`scrypt` hashed), first-run admin claim, and Firebase Auth Google Sign-In.
  - Live connected sockets, active chats, queue counts (`maleQueue`, `femaleQueue`, `otherQueue`), 14-day analytics charts, report queue, transcript inspection, offensive message removal, and temporary/permanent guest bans.
- **Bilingual & Dual-Theme UI**:
  - English (`en`) and Telugu (`te`) language toggle.
  - Light and Dark mode toggle.

---

## Project Structure

```
├── server.ts                  # Express + Socket.IO + Vite single-port server (port 3000)
├── src/
│   ├── App.tsx                # Client router & admin memory session
│   ├── index.css              # Tailwind CSS v4 + dark variant + fonts
│   ├── context/AppContext.tsx # Theme, i18n, guest session, Socket.IO client
│   ├── i18n/translations.ts   # English & Telugu copy
│   ├── lib/
│   │   ├── firebase.ts        # Firebase Client Auth SDK
│   │   └── firebase-admin.ts  # Firebase Admin SDK verification
│   ├── db/
│   │   ├── schema.ts          # PostgreSQL Drizzle schema
│   │   ├── index.ts           # pg.Pool connection (Object Method)
│   │   ├── drizzle.config.ts  # Drizzle Kit configuration
│   │   └── seed.ts            # Admin account seed script
│   ├── server/
│   │   ├── matchmaker.ts      # Strict FIFO gender matchmaking worker
│   │   ├── socket.ts          # Socket.IO handlers & disconnect cleanup
│   │   ├── guestSession.ts    # Guest token hashing & cookie lifecycle
│   │   ├── moderation.ts      # Profanity/spam filter, rate limit, auto-escalation
│   │   ├── adminAuth.ts       # scrypt password & HMAC/Firebase verification
│   │   └── routes.ts          # Guest, report/block, and admin REST endpoints
│   ├── components/
│   │   ├── Layout.tsx         # 3-zone top bar, toolbar, footer, Delete my data
│   │   └── ReportModal.tsx    # 8-category safety reporting modal
│   └── pages/
│       ├── LandingPage.tsx
│       ├── SetupPage.tsx
│       ├── QueuePage.tsx
│       ├── ChatPage.tsx
│       ├── PolicyPages.tsx    # Safety, Privacy, Terms, Contact/Grievance
│       ├── AdminLoginPage.tsx
│       └── AdminDashboardPage.tsx
```

---

## Environment Variables

Configure these in your runtime environment (see `.env.example`):

- `SQL_HOST` — PostgreSQL host or Cloud SQL Auth Proxy Unix socket path
- `SQL_DB_NAME` — PostgreSQL database name
- `SQL_USER` — Application read/write database user
- `SQL_PASSWORD` — Application database password
- `SQL_ADMIN_USER` — Migration admin database user (for Drizzle Kit)
- `SQL_ADMIN_PASSWORD` — Migration admin password
- `ADMIN_EMAIL` *(optional)* — Initial admin email synced automatically
- `ADMIN_PASSWORD` *(optional)* — Initial admin password (min 8 chars)

---

## Local Setup & Seeding

1. Install dependencies:
   ```bash
   npm install
   ```
2. Push the PostgreSQL schema using Drizzle Kit:
   ```bash
   npx drizzle-kit push --config=src/db/drizzle.config.ts
   ```
3. Seed an admin account (or claim it directly in the browser on `/admin/login` when no admin exists):
   ```bash
   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=YourStrongPassword npm run seed
   ```
4. Start the development server on port `3000`:
   ```bash
   npm run dev
   ```
5. Build & run in production:
   ```bash
   npm run build
   npm start
   ```
