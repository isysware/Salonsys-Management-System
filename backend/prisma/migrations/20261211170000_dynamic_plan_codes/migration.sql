-- Safely widen only plan-code storage from the legacy PostgreSQL enum to a
-- validated string identifier. Existing BASIC/STANDARD/PRO values are copied
-- byte-for-byte; uniqueness and historical references remain intact.
ALTER TABLE "plans" ALTER COLUMN "code" TYPE VARCHAR(40) USING "code"::text;
ALTER TABLE "plan_versions" ALTER COLUMN "planCode" TYPE VARCHAR(40) USING "planCode"::text;
ALTER TABLE "tenants" ALTER COLUMN "contractPlanCode" TYPE VARCHAR(40) USING "contractPlanCode"::text;
ALTER TABLE "subscriptions" ALTER COLUMN "planCode" TYPE VARCHAR(40) USING "planCode"::text;
ALTER TABLE "subscription_contract_snapshots" ALTER COLUMN "planCode" TYPE VARCHAR(40) USING "planCode"::text;
ALTER TABLE "subscription_scheduled_changes" ALTER COLUMN "targetPlanCode" TYPE VARCHAR(40) USING "targetPlanCode"::text;
DROP TYPE "PlanCode";
