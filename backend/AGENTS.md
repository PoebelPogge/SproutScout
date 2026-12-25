# Backend Guidelines (NestJS & Prisma)

## Stack & Konventionen
- NestJS Controller, Module, Services in `src/<domain>/`.
- Prisma Schema unter `prisma/schema.prisma`. Nach Schema-Änderungen: `npx prisma generate`.
- Guards: `JwtAuthGuard`, `RolesGuard` (`@Roles(Role.ADMIN)` etc.) für geschützte Endpunkte.
- Home Assistant MQTT Discovery liegt in `src/home-assistant/`.

## Tests & Build
- Typecheck / Build: `npm --workspace=backend run build`
- Tests: `npm --workspace=backend test`
- Antworte bei Verifikationen extrem knapp (nur Fehlerstellen mit Dateipfad & Zeilennummer).
