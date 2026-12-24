# SproutScout

Retrospective childhood event tracking logbook built with **Angular 19 + Angular Material 3 (PWA, DE/EN, Light/Dark Mode)** and **NestJS + PostgreSQL + Prisma**, featuring **Local + Authentik OIDC authentication**, **photo uploads**, **CSV/JSON export**, and **bidirectional Home Assistant MQTT Auto-Discovery**.

## Monorepo Structure

- `shared/` (`@sproutscout/shared`) – Shared TypeScript DTO contracts & enums
- `backend/` (`@sproutscout/backend`) – NestJS API, Prisma schema, Local & OIDC Auth, Media/Sharp processing, Export, MQTT Auto-Discovery
- `frontend/` (`@sproutscout/frontend`) – Angular 19 + Angular Material 3 mobile-first PWA

## Quick Start (Docker Compose)

1. Copy `.env.example` to `.env` and fill in strong secrets (`POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `APP_ENCRYPTION_KEY`).
2. Start the stack:
   ```bash
   docker compose up -d --build
   ```
3. Open `http://localhost:8080` (or your reverse-proxy URL) to create the initial **Admin** account.

## Local Development

1. Start PostgreSQL (e.g. `docker compose up -d postgres`) and configure `DATABASE_URL` in `.env`.
2. Install dependencies & generate Prisma client:
   ```bash
   npm install
   npm run build:shared
   npm run prisma:generate
   npm run prisma:migrate
   npm run prisma:seed
   ```
3. Run backend & frontend in separate terminals:
   ```bash
   npm run dev:backend   # http://localhost:3000/api (Swagger: /api/docs)
   npm run dev:frontend  # http://localhost:4200
   ```

## Authentik OIDC Setup

SproutScout enforces **strict admin approval** (no public signup, no JIT auto-provisioning):
1. In Authentik, create an OAuth2/OIDC Provider + Application with redirect URI:
   `https://<your-domain>/api/auth/oidc/callback`
2. Set `OIDC_ENABLED=true`, `OIDC_ISSUER_URL`, `OIDC_CLIENT_ID`, `OIDC_CLIENT_SECRET`, and `OIDC_REDIRECT_URI` in `.env`.
3. In SproutScout (**Family & Users**), pre-create each family member (or create an invite) with their verified email and desired role (`ADMIN`, `PARENT`, `VIEWER`). On their first Authentik login, their account is linked and pinned to their OIDC `sub`.

## Home Assistant MQTT Auto-Discovery

1. As an **Admin**, go to **Home Assistant → MQTT Broker (Admin)** to configure your existing MQTT broker (Host, Port, TLS, Username, Password encrypted via AES-256-GCM in PostgreSQL) and test the connection.
2. Under **Home Assistant → HA Triggers (Presets)**, create triggers for specific child + event-type combinations (e.g. *„Windel gewechselt (Nass)“*).
3. Each child appears as a Home Assistant Device (`SproutScout – <Child Name>`) with:
   - **Button** (`<prefix>/button/sproutscout/<slug>/config`) to log events from HA / physical Zigbee buttons (with debounce protection)
   - **Event** (`<prefix>/event/sproutscout/<slug>/config`) & **Device Automation Trigger** (`<prefix>/device_automation/sproutscout/<slug>/config`) to trigger HA automations
   - **Last Occurred Sensor** (`<prefix>/sensor/sproutscout/<slug>_last/config`, `device_class: timestamp`)
