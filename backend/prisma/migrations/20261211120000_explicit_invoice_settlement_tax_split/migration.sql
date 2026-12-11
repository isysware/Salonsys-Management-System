ALTER TABLE "invoice_allocations"
  ADD COLUMN "setupFeeNetPaisa" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "subscriptionNetPaisa" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "setupTaxPaisa" BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN "subscriptionTaxPaisa" BIGINT NOT NULL DEFAULT 0;

-- Reclassifies only derived allocation components; it does not change payment,
-- invoice, outstanding, or ledger balances. The migration is therefore safe for
-- posted history while making the gross/net/tax meaning auditable.
WITH component_totals AS (
  SELECT
    i.id AS "invoiceId",
    COALESCE(SUM(CASE WHEN l.purpose = 'SETUP_FEE' THEN l."subtotalPaisa" - l."discountPaisa" ELSE 0 END), 0) AS setup_net,
    COALESCE(SUM(CASE WHEN l.purpose = 'SETUP_FEE' THEN l."subtotalPaisa" - l."discountPaisa" + CASE WHEN i."isTaxInclusive" THEN 0 ELSE l."taxPaisa" END ELSE 0 END), 0) AS setup_gross,
    COALESCE(SUM(CASE WHEN l.purpose IN ('SUBSCRIPTION', 'EXTRA_BRANCH') THEN l."subtotalPaisa" - l."discountPaisa" ELSE 0 END), 0) AS subscription_net,
    COALESCE(SUM(CASE WHEN l.purpose IN ('SUBSCRIPTION', 'EXTRA_BRANCH') THEN l."subtotalPaisa" - l."discountPaisa" + CASE WHEN i."isTaxInclusive" THEN 0 ELSE l."taxPaisa" END ELSE 0 END), 0) AS subscription_gross
  FROM "invoices" i
  LEFT JOIN "invoice_lines" l ON l."invoiceId" = i.id
  GROUP BY i.id
)
UPDATE "invoice_allocations" a
SET
  "setupFeeNetPaisa" = CASE WHEN t.setup_gross > 0 THEN a."setupFeePaisa" * t.setup_net / t.setup_gross ELSE 0 END,
  "setupTaxPaisa" = a."setupFeePaisa" - CASE WHEN t.setup_gross > 0 THEN a."setupFeePaisa" * t.setup_net / t.setup_gross ELSE 0 END,
  "subscriptionNetPaisa" = CASE WHEN t.subscription_gross > 0 THEN a."subscriptionPaisa" * t.subscription_net / t.subscription_gross ELSE 0 END,
  "subscriptionTaxPaisa" = a."subscriptionPaisa" - CASE WHEN t.subscription_gross > 0 THEN a."subscriptionPaisa" * t.subscription_net / t.subscription_gross ELSE 0 END
FROM component_totals t
WHERE a."invoiceId" = t."invoiceId";

ALTER TABLE "invoice_allocations"
  ADD CONSTRAINT "chk_invoice_allocations_component_tax_split"
  CHECK (
    "setupFeePaisa" = "setupFeeNetPaisa" + "setupTaxPaisa"
    AND "subscriptionPaisa" = "subscriptionNetPaisa" + "subscriptionTaxPaisa"
    AND "setupFeeNetPaisa" >= 0
    AND "subscriptionNetPaisa" >= 0
    AND "setupTaxPaisa" >= 0
    AND "subscriptionTaxPaisa" >= 0
  );
