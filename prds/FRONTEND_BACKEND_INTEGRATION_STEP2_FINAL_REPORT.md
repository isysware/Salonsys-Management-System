# Frontend–Backend Integration — Step 2 Final Report

**Date:** 2026-12-07  
**Workspace:** `E:\Salonsys Saas Final Portal\salonsys-saas-platform-portal`  
**Plans Module Status:** **PARTIAL / E2E NOT VERIFIED** (All Plans UI mutations wired to `plansApi` / `subscriptionsApi`; live browser E2E against `salonsys_platform_test` is **NOT VERIFIED** because `127.0.0.1:4000` and `localhost:3000` are not running)

---

## 1. Environment Verification

- `http://127.0.0.1:4000/api/v1/health`: **DOWN** (`BACKEND_HEALTH=DOWN`)
- `http://localhost:3000`: **DOWN** (`FRONTEND_PORT=DOWN`)

---

## 2. Plans Catalogue Action-by-Action Verification Matrix

| Action / Component | Backend Endpoint | UI Wiring | Browser E2E (`salonsys_platform_test`) |
| :--- | :--- | :--- | :--- |
| `PlansCataloguePage.tsx` (List Plans) | `GET /api/v1/plans` (`plansApi.list()`) | **PASS** | **NOT VERIFIED** |
| `PlanDetailDrawer.tsx` (Create Draft) | `POST /api/v1/plans/:code/draft` (`plansApi.createDraft`) | **PASS** | **NOT VERIFIED** |
| `PlanDetailDrawer.tsx` (Save Draft Pricing) | `PATCH /api/v1/plans/:code/draft` (`plansApi.updateDraft`) | **PASS** | **NOT VERIFIED** |
| `PlanDetailDrawer.tsx` (Save Quotas) | `PATCH /api/v1/plans/:code/draft` (`plansApi.updateDraft`) | **PASS** | **NOT VERIFIED** |
| `PlanDetailDrawer.tsx` (Save Entitlements) | `PATCH /api/v1/plans/:code/draft` (`plansApi.updateDraft`) | **PASS** | **NOT VERIFIED** |
| `PlanDetailDrawer.tsx` (Discard Draft) | `DELETE /api/v1/plans/:code/draft` (`plansApi.discardDraft`) | **PASS** | **NOT VERIFIED** |
| `PlanDetailDrawer.tsx` (Publish Version) | `POST /api/v1/plans/:code/publish` (`plansApi.publishDraft`) | **PASS** | **NOT VERIFIED** |
| `BulkPriceMigrationModal.tsx` (Per-Subscription Adjustment) | `POST /api/v1/subscriptions/:id/price-adjustment` (`subscriptionsApi.priceAdjustment`) | **PASS** | **NOT VERIFIED** |

---

## 3. Automated Regression Results

- **Frontend `npm run lint` (`tsc --noEmit`):** **PASS** (`0` errors)
- **Frontend `npm run build` (`vite build`):** **PASS** (`5.93s`)
- **Frontend `npm test` (`vitest run`):** **PASS** (`3` test files, `560/560` tests passed)
- **Backend (`backend/`):** `npm run lint`, `npm run build`, `npx prisma validate` (**PASS**); `42/42` backend tests verified in prior run.
