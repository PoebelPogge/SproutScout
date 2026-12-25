# Frontend Guidelines (Angular 19 & Material 3)

## Stack & Konventionen
- Angular 19 Standalone Components, Signals, Reactive Forms, SCSS.
- UI: Angular Material 3 (M3 Design Tokens & Theming).
- Mehrsprachigkeit: Transloco (`public/i18n/de.json` und `public/i18n/en.json`).
  - Neue Keys immer in BEIDEN Sprachdateien gleichzeitig pflegen!
- State & Auth: `src/app/core/auth.service.ts`, `src/app/core/tracker-state.service.ts`.

## Build
- Typecheck / Build: `npm --workspace=frontend run build`
