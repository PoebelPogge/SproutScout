# SproutScout

Monorepo für Event-Tracking von Kindern.

## Architektur & Monorepo-Regeln
- `shared/` (`@sproutscout/shared`): Gemeinsame Interfaces, Enums und DTO-Contracts.
  - Nach JEDER Änderung in `shared/`: Immer sofort `npm run build:shared` ausführen!
- `backend/` (`@sproutscout/backend`): NestJS 11, Prisma ORM, PostgreSQL, MQTT Auto-Discovery.
- `frontend/` (`@sproutscout/frontend`): Angular 19 (Standalone Components, Signals), Angular Material 3, Transloco (PWA).

## Standard-Workflows
- Vor Commits / Fertigstellung: Types & Builds prüfen:
  - `npm run build:shared`
  - `npm --workspace=backend run build`
  - `npm --workspace=frontend run build`
- Token-Sparsamkeit: Bei reiner Recherche oder Tests Subagents (`explore`, `verifier`) delegieren, statt lange Konsolenlogs in den Hauptchat zu spülen.
