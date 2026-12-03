-- CreateEnum
CREATE TYPE "RefundStatus" AS ENUM ('PENDING_APPROVAL', 'DISBURSED', 'REJECTED');

-- CreateEnum
CREATE TYPE "BatchRenewalRunStatus" AS ENUM ('COMPLETED', 'PARTIAL_FAILURE', 'FAILED');

-- AlterTable
ALTER TABLE "invoice_allocations" ADD COLUMN     "isReversed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reversedAt" TIMESTAMPTZ(6),
ADD COLUMN     "reversedReason" TEXT,
ADD COLUMN     "unwoundAmountPaisa" BIGINT NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "extraBranchesPaisa" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "replacesInvoiceId" UUID;

-- AlterTable
ALTER TABLE "payment_proofs" ADD COLUMN     "fileSha256" VARCHAR(64),
ADD COLUMN     "fileSizeBytes" INTEGER,
ADD COLUMN     "mimeType" VARCHAR(80),
ADD COLUMN     "originalFileName" VARCHAR(255),
ADD COLUMN     "storageDriver" VARCHAR(32),
ADD COLUMN     "storageKey" VARCHAR(255);

-- AlterTable
ALTER TABLE "refund_records" ADD COLUMN     "approvedAt" TIMESTAMPTZ(6),
ADD COLUMN     "approvedById" UUID,
ADD COLUMN     "approvedByName" VARCHAR(128),
ADD COLUMN     "idempotencyKey" VARCHAR(128),
ADD COLUMN     "rejectedAt" TIMESTAMPTZ(6),
ADD COLUMN     "rejectedReason" TEXT,
ADD COLUMN     "status" "RefundStatus" NOT NULL DEFAULT 'DISBURSED';

-- CreateTable
CREATE TABLE "billing_batch_runs" (
    "id" UUID NOT NULL,
    "runKey" VARCHAR(64) NOT NULL,
    "idempotencyKey" VARCHAR(128),
    "leadTimeDays" INTEGER NOT NULL,
    "asOfDate" DATE NOT NULL,
    "status" "BatchRenewalRunStatus" NOT NULL,
    "totalEvaluated" INTEGER NOT NULL,
    "createdCount" INTEGER NOT NULL,
    "skippedCount" INTEGER NOT NULL,
    "alreadyGeneratedCount" INTEGER NOT NULL,
    "failedCount" INTEGER NOT NULL,
    "outcomesJson" JSONB NOT NULL,
    "triggeredById" UUID,
    "triggeredByName" VARCHAR(128) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_batch_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "billing_batch_runs_runKey_key" ON "billing_batch_runs"("runKey");

-- CreateIndex
CREATE UNIQUE INDEX "billing_batch_runs_idempotencyKey_key" ON "billing_batch_runs"("idempotencyKey");

-- CreateIndex
CREATE INDEX "billing_batch_runs_createdAt_idx" ON "billing_batch_runs"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "payment_proofs_tenantId_fileSha256_idx" ON "payment_proofs"("tenantId", "fileSha256");

-- CreateIndex
CREATE UNIQUE INDEX "refund_records_idempotencyKey_key" ON "refund_records"("idempotencyKey");

-- AddForeignKey
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_replacesInvoiceId_fkey" FOREIGN KEY ("replacesInvoiceId") REFERENCES "invoices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Step 4 PostgreSQL Business Invariants & Concurrency Guards
CREATE UNIQUE INDEX "idx_invoices_one_first_per_sub"
  ON "invoices"("subscriptionId")
  WHERE "purpose" = 'FIRST_INVOICE' AND "status" <> 'VOIDED' AND "subscriptionId" IS NOT NULL;

ALTER TABLE "invoice_allocations"
  ADD CONSTRAINT "chk_invoice_allocations_unwound" CHECK (
    "unwoundAmountPaisa" >= 0 AND "unwoundAmountPaisa" <= "amountPaisa"
  );

ALTER TABLE "billing_batch_runs"
  ADD CONSTRAINT "chk_billing_batch_runs_counts" CHECK (
    "leadTimeDays" >= 0
    AND "totalEvaluated" >= 0
    AND "createdCount" >= 0
    AND "skippedCount" >= 0
    AND "alreadyGeneratedCount" >= 0
    AND "failedCount" >= 0
  );
