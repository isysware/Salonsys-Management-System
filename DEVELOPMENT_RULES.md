# SalonSys SaaS Platform Portal — Permanent Development Rules

**Applies To:** All current and future frontend, backend, database, integration, testing, and deployment work inside `E:\Salonsys Saas Final Portal\salonsys-saas-platform-portal`.

Every human engineer and AI coding agent MUST read and follow this document before beginning any implementation task.

---

## RULE 01 — No Unnecessary Code Comments

Maintain clean, professional, readable, and production-quality source code.

- Do not add unnecessary, redundant, or obvious code comments.
- Do not add AI-generated explanatory paragraphs inside source files.
- Do not add decorative comment blocks or unnecessary section separators.
- Do not leave obsolete commented-out code.
- Do not leave unnecessary `TODO`, `FIXME`, or placeholder comments.
- Do not explain obvious variables, functions, or standard programming operations.
- Use meaningful variable names, function names, and proper code structure.
- Retain only essential comments explaining complex business rules, financial calculations, security constraints, and non-obvious technical decisions.
- Preserve legally required notices and necessary documentation comments.

The codebase must remain clean, maintainable, and professional.

---

## RULE 02 — Strictly No Mock or Dummy Business Data

The actual software must never depend on mock data, dummy records, fake API responses, or hardcoded business transactions.

- No dummy salons.
- No dummy tenants.
- No fake customers.
- No fake users.
- No dummy subscriptions.
- No fake invoices.
- No fake payments.
- No fake collections.
- No hardcoded financial balances.
- No fabricated dashboard statistics.
- No randomly generated report values.
- No simulated successful API responses.
- No fallback mock data when the backend or database is unavailable.

All operational data must originate from the actual PostgreSQL database through authorized backend APIs.

If no records exist, display proper empty states, zero balances, and zero statistics.

If an API fails, display an appropriate error state. Never substitute fabricated data.

**Permitted Baseline & Testing Boundaries:**
- Approved system configuration records, canonical roles, permission definitions, subscription plan configurations, and securely provisioned administrator accounts are permitted.
- Isolated test fixtures and mocks are permitted exclusively within automated testing environments (`salonsys_platform_test` and test suites). They must never appear in the actual application, development business database (`salonsys_platform_dev`), or production database.
- During frontend integration, identify and safely replace all existing mock data dependencies with real backend API integrations.
- Do not prematurely remove existing frontend dependencies in a way that breaks the application during backend-only implementation batches.

---

## RULE 03 — Mandatory Agent Compliance

Before every implementation task:

1. Read all existing foundational project instructions (`prds/AGENTS.md`, `prds/agent.md`, PRD/TRD, and current step specifications).
2. Read `DEVELOPMENT_RULES.md` (this file in the project root).
3. Follow all rules in `DEVELOPMENT_RULES.md` throughout implementation.
4. Verify compliance before marking the task complete.
5. Include compliance results in the single consolidated implementation report.

**Reporting Discipline:**
- **One implementation prompt = One consolidated implementation report.**
- Do not create multiple audit or testing reports.

These instructions apply to all current and future frontend, backend, database, integration, testing, and deployment batches.
