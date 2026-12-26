-- AlterEnum
ALTER TYPE "OnboardingProvisioningStatus" ADD VALUE 'ABANDONED';

-- AlterTable
ALTER TABLE "plan_draft_versions" ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "subscription_scheduled_changes" ADD COLUMN     "createdById" UUID,
ADD COLUMN     "createdByName" VARCHAR(128);

-- AlterTable
ALTER TABLE "tenant_onboarding_states" ADD COLUMN     "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "currentStage" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "draftPayloadJson" JSONB,
ADD COLUMN     "idempotencyKey" VARCHAR(128),
ADD COLUMN     "stageHistoryJson" JSONB NOT NULL DEFAULT '[]',
ALTER COLUMN "tenantId" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "tenant_onboarding_states_idempotencyKey_key" ON "tenant_onboarding_states"("idempotencyKey");

-- Step 3 PostgreSQL Business Invariants & Concurrency Guards
CREATE UNIQUE INDEX "idx_subscriptions_one_open_per_tenant"
  ON "subscriptions"("tenantId")
  WHERE "status" IN ('PENDING', 'TRIALING', 'ACTIVE', 'GRACE', 'PAST_DUE', 'SUSPENDED');

CREATE UNIQUE INDEX "idx_scheduled_changes_one_pending_per_sub"
  ON "subscription_scheduled_changes"("subscriptionId", "changeKind")
  WHERE "status" = 'PENDING';

CREATE UNIQUE INDEX "idx_temp_discounts_one_active_per_sub"
  ON "subscription_temporary_discounts"("subscriptionId")
  WHERE "isActive" = true;

ALTER TABLE "tenant_onboarding_states"
  ADD CONSTRAINT "chk_onboarding_stage_bounds" CHECK (
    "currentStage" >= 1 AND "currentStage" <= 6
    AND "completedStep" >= 0 AND "completedStep" <= 6
  );

ALTER TABLE "plan_draft_versions"
  ADD CONSTRAINT "chk_plan_draft_versions_bounds" CHECK (
    "monthlyPricePaisa" >= 0
    AND "annualPricePaisa" >= 0
    AND "setupFeePaisa" >= 0
    AND "extraBranchMonthlyPricePaisa" >= 0
    AND "includedBranches" >= 1
    AND "maxBranches" >= 1
    AND "maxStaff" >= 1
    AND "maxDevices" >= 1
    AND "includedBranches" <= "maxBranches"
  );
