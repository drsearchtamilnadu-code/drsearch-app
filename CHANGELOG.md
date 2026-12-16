# Changelog

## 0.2.0 (2026-12-16) DR.SEARCH brand system
- Official palette and design tokens (spacing, radius, shadow, type scale) in `mobile/src/lib/theme.ts`; see `docs/BRAND.md`.
- Deep Royal Blue navigation (headers, tab bar) with logo in the header; Electric Blue primary buttons; Orange highlights for negative reviews, approvals and errors; Gold ratings.
- New login screen with logo hero; status badges on reviews and clients; tinted notices; KPI tiles with accent bars.
- App icon, Android adaptive icon and splash screen from the official logo, with the Google "G" removed for Play Store compliance; light and dark themes.

## 0.1.0 (2026-12-16) Phase 1 and 2 foundation
- Backend API (Node.js, Express 5, TypeScript, PostgreSQL) with migrations.
- Roles: super admin, employee, client. Data isolation enforced in one place (`backend/src/auth/access.ts`).
- Admin: create and suspend clients, create employees, assign clients, platform stats, Google API config page data.
- Google Business Profile layer (`backend/src/google/`): mock provider (labelled sample data) and live provider on official endpoints, switched by `GBP_MODE`.
- Claude review replies with structured output, deterministic safety checks, approval queue, auto-publish rules, duplicate-reply prevention, AI usage tracking, audit log.
- OAuth tokens encrypted with AES-256-GCM.
- Android app (Expo SDK 58, Expo Router): login, client tabs (Home, Reviews, Posts, Services, Profile), staff tabs (Dashboard, Clients, Account), review approval, light and dark themes, pull to refresh.
- 12 backend tests covering isolation, permissions, reply workflow and encryption.
