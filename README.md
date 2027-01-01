# TDW Network — Forum, Whitelist Admin Panel & Roblox API Server

A full-stack, invite-only XenForo-style dark community forum built for Roblox games, featuring:
- **Homepage** matching the `HOW TO PLAY` 4-step layout with an interactive carousel (`slide-1.jpg`–`slide-4.jpg`).
- **XenForo-Style Forum** with live Chat box (shoutbox), Information & Community categories (`Announcements`, `Development`, `Rules`, `Controls`, `Documents`, `Blacklists`, `Polls`, `Discord`, `Game Link`), threads, replies, likes, search, members directory, groups, and FAQ.
- **Invite-Only Registration & Login** with live invite code validation, username, email, and password (Looksmax.org / XenForo-inspired animated buttons & modals).
- **Roblox Account Linking** with unique verification code generation (`TDW-LINK-XXXX`), Roblox bio lookup, in-game verification endpoint, and local demo confirmation.
- **Admin Panel** for single/bulk invite code generation, whitelist approval/blacklisting, manual Roblox account linking, site settings, audit logs, and API key rotation.
- **Roblox API Bridge** (`/api/roblox/*`) ready to connect directly to `roblox/TDWWhitelist.server.lua`.

## Quick Start

```bash
npm install
npm start
```

Open `http://localhost:3000` in your browser.

## Default Demo Credentials (auto-seeded on first run)

| Item | Value |
|------|-------|
| Admin Username | `Admin` |
| Admin Email | `admin@tdw.network` |
| Admin Password | `TDWAdmin2027!` |
| Starter Invite Code | `TDW-WELCOME-2027` |

## Roblox API Endpoints

All `/api/roblox/*` endpoints require the `x-api-key` header (view or rotate it in **Admin Panel → Roblox API**).

- `GET /api/roblox/whitelist/check?userId=123456` — Check if a player may join (`{ allowed, status, forumUsername, role, reason }`).
- `GET /api/roblox/whitelist` — Download the full whitelisted roster.
- `POST /api/roblox/verify` — Verify an in-game link code (`{ code, userId, username }`).
- `POST /api/roblox/heartbeat` — Report live player/server count (`{ players, servers }`).

## Roblox Studio Setup

1. Open your Roblox game in Studio.
2. Enable **Game Settings → Security → Allow HTTP Requests**.
3. Place [TDWWhitelist.server.lua](roblox/TDWWhitelist.server.lua) inside `ServerScriptService`.
4. Replace `API_BASE` with your deployed public server URL and `API_KEY` with the key from **Admin Panel → Roblox API**.
