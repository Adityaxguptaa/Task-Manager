# Team Task Manager

A full-stack team task management web app. React + Vite frontend, Express + Postgres backend, contract-first via OpenAPI.

## Architecture

- `lib/api-spec` — OpenAPI source of truth (`openapi.yaml`). Run `pnpm --filter @workspace/api-spec run codegen` after edits.
- `lib/api-zod` — generated Zod request/response schemas.
- `lib/api-client-react` — generated React Query hooks; `setAuthTokenGetter` wires bearer token into custom-fetch.
- `lib/db` — Drizzle Postgres schema (users, projects, project_members, tasks, task_activity).
- `artifacts/api-server` — Express 5 backend mounted at `/api`. JWT auth (HS256, signed with `SESSION_SECRET`). Routes: `auth`, `users`, `projects` (with members), `tasks` (project-scoped + my tasks), `dashboard` (summary + activity).
- `artifacts/team-task-manager` — Vite + React + shadcn frontend. Wouter routes, AuthProvider in `src/lib/auth.tsx`, calm productivity (forest/sage/sand) palette.

## Auth

- Tokens issued on `/api/auth/register` and `/api/auth/login` (7d TTL).
- Sent as `Authorization: Bearer <token>`.
- `requireAuth` middleware decodes and attaches `req.user`.
- Project access is enforced by `ensureProjectAccess` / `ensureProjectAdmin` (per-project role).

## Roles

- Global `users.role` exists but everyone defaults to `member`. Per-project roles (`admin`, `member`) live in `project_members.role` and gate project-management actions.
- The user who creates a project is its owner and admin. Only the owner can delete the project.

## Activity feed

- `task_activity` rows are inserted on task create, status change, completion, and assignment change.
- Surfaced via `/api/dashboard/activity`.

## Common commands

- `pnpm --filter @workspace/db run push` — push Drizzle schema to Postgres.
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API zod + react hooks after editing `openapi.yaml`.
- `pnpm run typecheck` — full repo typecheck (libs + leaf packages).
