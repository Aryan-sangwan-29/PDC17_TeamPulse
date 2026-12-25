# TeamPulse (`PDC17_TeamPulse`)

## Problem Statement

Real-life college fests, hackathons, club drives, and on-ground event teams rarely fail because people lack intent—they fail because coordination breaks down in the last two hours. Imagine a coordinator managing 20 volunteers across stage setup, sponsor booths, gate check-ins, and refreshments: one member gets dumped with five pending tasks right before doors open, another finishes early and sits idle, and group chats bury who actually owns what. Heavy enterprise tools feel like overkill for fast student crews, while ad-hoc spreadsheets have no scoped personal view, no instant QR onboarding, and no structured way to rescue missed deadlines with a clear audit trail.

## Live Deployment

- **Vercel Live URL:** https://pdc17teampulse-aryan-sangwan-29s-projects.vercel.app/

## Solution

TeamPulse gives event and college teams a lightweight operations workspace hosted on Vercel with Neon PostgreSQL:

- **Manager-Led Team Setup & Direct QR Join:** Managers create a team to receive an auto-generated Team Code and a downloadable QR code pointing straight to `/join`, so members can join with their name and email without complex account setup.
- **Scoped Personal View + Global Sheet:** Each member sees only their own assigned tasks (with deadlines and status), while the Global Sheet keeps everyone aligned on overall team progress.
- **Real-Time Status Toggling:** Members switch tasks between `Not Completed Yet` and `Completed`, immediately syncing the Global Sheet and writing to the activity timeline.
- **Workload Auto-Rebalance Engine:** Managers can trigger rebalancing to redistribute pending tasks from overloaded members toward lighter teammates while preserving an audit log.
- **Obsidian & Gold UI with Theme Toggle:** Dark-first obsidian and gold styling with a persistent light/dark mode toggle.

## Project Structure

```text
PDC17_TeamPulse/
├── api/
│   └── index.js
├── public/
│   ├── app.js
│   ├── index.html
│   └── styles.css
├── .env.example
├── .gitignore
├── db.js
├── package.json
├── README.md
├── server.js
└── vercel.json
```
## How It Works (End-to-End Working)

1. **Manager Signup / Login:** A manager creates an account or logs in using email and password. Passwords are hashed with `bcryptjs`, and a signed JWT session is stored in an `httpOnly` cookie (`tp_token`).
2. **Team Creation & QR Generation:** The manager creates a team and the backend auto-generates a unique Team Code (format: `TP-XXXXXX`). The dashboard renders a downloadable QR code pointing directly to `/join?team=<name>&code=<code>&via=qr`.
3. **Direct Team Member Join (`/join`):** Scanning the QR code (or opening `/join` manually) takes members straight to the **Login as a Team** screen with Team Name and Team Code pre-filled. Members join using only their name and email—no password setup required—and their entry method (`qr` or `code`) is logged.
4. **Scoped Personal Tasks & Global Sheet:** Once inside, members see two synced views:
   - **My Tasks (Personal View):** Shows only tasks assigned to that specific member, where they can toggle status between `Not Completed Yet` and `Completed`.
   - **Global Sheet:** Displays all team tasks, assignees, deadlines, rebalance counts, and live completion status for the entire team.
5. **Workload Auto-Rebalance Engine:** From the manager dashboard, clicking **Auto-Rebalance Workload** counts pending tasks per member and shifts unfinished tasks from overloaded members to teammates with fewer pending tasks (whenever the load gap is 2 or more).
6. **Live Activity Timeline:** Every join, team creation, task assignment, status toggle, and rebalance action is saved to `activity_logs` and displayed in the Activity tab.
7. **Theme Toggle:** Users can switch between Obsidian & Gold **Dark Mode** and **Light Mode**, saved persistently in `localStorage` (`tp_theme`).

## How the Tech Stack Works Together

- **Client (`public/index.html`, `public/styles.css`, `public/app.js`):** Handles UI rendering, theme persistence, QR URL parsing (`/join`), and calls backend REST APIs using `fetch()` with JSON payloads and session cookies.
- **API & Routing (`server.js` + `api/index.js` + `vercel.json`):** `vercel.json` routes `/api/*` requests to the Express app exported via `api/index.js` and serves the frontend shell for SPA routes like `/join`. Express validates JWT cookies, enforces manager/member permissions, and runs workload rebalancing logic.
- **Database Layer (`db.js` + Neon PostgreSQL):** Uses `pg.Pool` with SSL enabled for Neon Postgres. On the first database-backed request, `initDb()` automatically creates the required tables (`users`, `teams`, `team_members`, `tasks`, `activity_logs`) if they do not exist.

## Tech Stack Used

- **Frontend:** HTML5, CSS3 (CSS Variables, Dark/Light mode), Vanilla JavaScript
- **Backend:** Node.js, Express.js
- **Database:** Neon PostgreSQL (`pg`)
- **Authentication & Security:** JWT (`jsonwebtoken`), `bcryptjs`, `cookie-parser` (`httpOnly` cookies)
- **QR Code Generation:** QRServer API (`api.qrserver.com`)
- **Hosting & Deployment:** Vercel (Serverless Functions + Static Hosting)

