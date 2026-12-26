-- Additive Batch 3 entitlement contract fields. Existing rows remain legacy-compatible.
CREATE TYPE "EntitlementMode" AS ENUM ('LEGACY_MODULES', 'PAGE_LEVEL');

ALTER TABLE "plan_versions" ADD COLUMN "entitlementMode" "EntitlementMode" NOT NULL DEFAULT 'LEGACY_MODULES';
ALTER TABLE "plan_draft_versions" ADD COLUMN "entitlementMode" "EntitlementMode" NOT NULL DEFAULT 'LEGACY_MODULES';
ALTER TABLE "subscription_contract_snapshots" ADD COLUMN "entitlementMode" "EntitlementMode" NOT NULL DEFAULT 'LEGACY_MODULES';
ALTER TABLE "subscription_contract_snapshots" ADD COLUMN "registryVersion" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "subscription_contract_snapshots" ADD COLUMN "pageEntitlementKeys" JSONB NOT NULL DEFAULT '[]';
