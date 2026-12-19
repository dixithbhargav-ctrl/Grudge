# GRUDGE '27 — Clash of Olympus

A full-stack sports tournament dashboard featuring a public live viewer page (`/`) and a multi-admin management panel (`/admin.html`), built in an ancient Greek mythology **"Clash of Olympus"** theme.

## Tech Stack

- **Backend:** Node.js, Express
- **Database:** SQLite via `better-sqlite3` (stored in `/data/grudge27.db`)
- **Authentication:** `bcryptjs` password hashing, JWT in `httpOnly` cookies
- **Uploads:** `multer` storing video announcements in `/data/uploads`
- **Frontend:** Plain HTML, CSS, and vanilla JavaScript (`public/`)

## Quick Start

1. Install dependencies:
   ```bash
   npm install
   ```
2. Start the server:
   ```bash
   npm start
   ```
3. Open the public viewer at [http://localhost:3000](http://localhost:3000) and the admin panel at [http://localhost:3000/admin.html](http://localhost:3000/admin.html).
4. On first launch, visit `/admin.html` to create the initial administrator account.

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP port the Express server listens on |
| `MAX_VIDEO_MB` | `200` | Maximum allowed upload size (in MB) for announcement videos |
| `COOKIE_SECURE` | `0` | Set to `1` when serving over HTTPS so auth cookies carry the `Secure` flag |
| `JWT_SECRET` | Auto-generated | Optional signing secret (at least 16 chars). If omitted, a persistent secret is generated in `data/.jwt_secret` |
| `TRUST_PROXY` | `0` | Set to `1` when running behind a reverse proxy (Nginx, Caddy, Render, Railway) so login rate limiting uses the client IP |

## Features

- **Public Viewer (`/`):**
  - Live tournament header with customizable subtitle
  - **Decrees from Olympus:** Announcements with embedded HTML5 video playback
  - **The Pantheon Rankings:** Auto-calculated standings (`Win = 2`, `Draw = 1`, `Loss = 0`) ranked by points, goal difference, and goals scored, with gold/silver/bronze top-3 styling
  - **Battles:** Completed match results (winner highlighted in gold) and upcoming fixtures
  - Auto-refreshes every 15 seconds without reloading and without interrupting playing videos
- **Multi-Admin Panel (`/admin.html`):**
  - First-admin setup flow and rate-limited login (10 attempts per 10 minutes per IP)
  - Concurrent multi-admin sessions across devices
  - Manage teams, schedule/record/edit/delete battles, post/edit/delete announcements with video upload progress bar, manage admins, change password, and edit header subtitle

## Production Deployment Notes

1. Run behind an HTTPS reverse proxy (e.g., Nginx or Caddy) and configure:
   ```bash
   PORT=3000 COOKIE_SECURE=1 TRUST_PROXY=1 npm start
   ```
2. Increase your reverse proxy's max body size (for example, `client_max_body_size 210M;` in Nginx) to match `MAX_VIDEO_MB`.
3. Persist the `/data` directory across deployments or container restarts so the SQLite database (`grudge27.db`), JWT secret (`.jwt_secret`), and uploaded videos (`uploads/`) are preserved.
