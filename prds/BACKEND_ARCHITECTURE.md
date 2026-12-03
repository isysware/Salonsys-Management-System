# SalonSys SaaS Platform Portal — Backend Architecture

**Runtime:** Node.js (`>=22.0.0`, verified on `v24.19.0`) + Express `4.22.3` + TypeScript `5.8.3` (`NodeNext` ESM)  
**ORM / Database:** Prisma `6.19.3` + PostgreSQL  
**Validation / Logging:** Zod `3.24.2` + Pino `9.6.0`

---

## 1. Folder Structure & Layering

```text
backend/
├── prisma/
│   ├── migrations/
│   │   ├── migration_lock.toml
│   │   └── 0001_init/migration.sql     # Complete DDL + partial unique indexes + CHECK constraints
│   ├── schema.prisma                   # 48 models across Domains A–I
│   ├── seed.ts                         # Repeatable non-destructive baseline seed CLI & module
│   └── seedConfig.ts                   # Approved roles, 8x7 matrix, settings, and plan baselines
├── src/
│   ├── app.ts                          # Express app factory (Helmet, CORS, JSON parser, logger, routes, errors)
│   ├── server.ts                       # Process bootstrap & SIGINT/SIGTERM graceful Prisma shutdown
│   ├── config/env.ts                   # Zod env validator + PostgreSQL credential redactor
│   ├── database/prisma.ts              # Singleton PrismaClient + safe SELECT 1 health probe
│   ├── middleware/
│   │   ├── errorHandler.ts             # AppError / ZodError / safe 500 JSON mapper (no stack trace leaks)
│   │   ├── notFoundHandler.ts          # Structured 404 ROUTE_NOT_FOUND responder
│   │   └── requestLogger.ts            # Request/response logging with x-correlation-id propagation
│   ├── modules/
│   │   ├── health/                     # Active Step 1 infrastructure module (/api/v1/health*)
│   │   │   ├── health.routes.ts
│   │   │   ├── health.controller.ts
│   │   │   └── health.service.ts
│   │   └── index.ts                    # Deferred modules registry (Steps 2–5)
│   ├── lib/
│   │   ├── errors.ts                   # Typed HTTP error hierarchy
│   │   ├── logger.ts                   # Pino JSON logger with secret redaction
│   │   └── money.ts                    # Integer paisa <-> BigInt conversion & MAX_SAFE_INTEGER guards
│   ├── types/common.ts                 # Shared API response envelopes
│   └── tests/                          # Vitest unit & HTTP Supertest suites
├── .env.example
├── .gitignore
├── package.json
├── tsconfig.json
└── vitest.config.ts
```

---

## 2. Core Architectural Guarantees

1. **Frontend Independence:** Zero shared imports with `frontend/src/` yet; frontend remains intact inside `frontend/` on its simulated `PlatformStore` + `localStorage` until later integration batches.
2. **External Application Isolation:** Separate `DATABASE_URL` / `DIRECT_URL` targeting dedicated `salonsys_platform_*` database; zero access to operational Salon Management Software (`E:\Salon SAAS Final Software`).
3. **Minor-Unit Monetary Safety:** All posted database monetary values use PostgreSQL `BIGINT` mapped via `BigInt` (`src/lib/money.ts`). Serialization validates bounds (`Number.MAX_SAFE_INTEGER`) rather than using lossy floating-point numbers.
4. **Secret Redaction & Safe Diagnostics:** `pino` logger redacts `authorization`, `cookie`, `passwordHash`, `token`, `refreshToken`, `secret`, `DATABASE_URL`, and `DIRECT_URL`. Health responses use `maskDatabaseUrl()` so credentials never appear in API JSON or logs.
5. **Modular Controller → Service → Database Separation:** HTTP routes contain zero business logic; Express `createApp()` accepts dependency-injected probes for deterministic unit/integration testing without requiring live DB credentials during CI.
