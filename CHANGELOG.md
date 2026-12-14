# Changelog

All notable changes to **CommerceIQ** are documented in this file.

## [1.0.0] — Production Hardening & Public Release

### Added
- **Unified Automated Test Suite (`npm test` / `tests/runAllTests.ts`)**: 21 automated tests spanning grain-safe analytical reconciliation, RFM/Pareto/filter edge cases, CSV upload & schema validation, large geolocation compaction performance, Express API security headers/CORS/rate-limiting, and AI service failure resilience (`503`, `403`, `429`, `504`, `502`).
- **CSV Upload Hardening (`src/engine/csvParser.ts`)**: Added extension/MIME enforcement, 50 MB standard / 85 MB geolocation file size caps, duplicate/blank header rejection before PapaParse header renaming, UTF-8 BOM handling, and streaming `compactGeolocationRows` centroid aggregation for large geolocation datasets.
- **Production Deployment Config (`render.yaml`)**: Added Render blueprint with `npm install && npm run build`, `npm start`, `NODE_ENV=production`, and `/api/health` readiness check.
- **Release Documentation**: Added `CONTRIBUTING.md`, `CHANGELOG.md`, Mermaid architecture diagram in `ARCHITECTURE.md`, and complete deployment/Olist compliance guides in `README.md`.

### Security & Stability Improvements
- Hardened `server.ts` with `export function createApp()`, security headers (`nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Resource-Policy`, production `HSTS`), origin-validated `/api/*` CORS, `415`/`400`/`413` input validation without stack traces, `405`/`404` API route guards, `25s` Gemini `AbortController` timeout, and sanitized upstream error mapping.
- Locked concurrent CSV parsing in `UploadWizardModal.tsx`, added `Escape` dismissal and ARIA dialog/menu attributes across `UploadWizardModal.tsx` and `App.tsx`.
- Fixed stale record drawer state in `DataQualityView.tsx` and added `useDeferredValue` search optimization in `DataExplorerView.tsx`.
- Removed unused `motion` dependency and declared `"engines": { "node": ">=22.18.0" }` in `package.json`.
