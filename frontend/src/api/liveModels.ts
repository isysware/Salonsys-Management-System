import type { Invoice, Plan, PlanVersion, Tenant, PaymentAccount, PlatformAuditEvent } from '../domain/types';

export type Dto = Record<string, any>;

export function mapPlanVersion(dto: Dto): PlanVersion {
  return { ...dto, ...dto.quotas, description: dto.description ?? '', versionNumber: dto.versionNumber ?? dto.targetVersionNumber,
    publishedBy: dto.publishedById, isActive: dto.isActive ?? false } as PlanVersion;
}

export function mapPlan(dto: Dto): Plan {
  // A plan may be draft-only, or the API may return an effective historical
  // version without populating `currentVersion`. Both are valid plan-detail
  // contracts and must not make the entire live-data load stale.
  const versions = Array.isArray(dto.versions) ? dto.versions : [];
  const draftVersion = dto.draftVersion ? mapPlanVersion(dto.draftVersion) : null;
  const currentSource = dto.currentVersion ?? dto.effectiveVersion ?? dto.draftVersion;
  const currentVersion = currentSource ? mapPlanVersion(currentSource) : draftVersion;
  if (!currentVersion) throw new Error('Incomplete plan detail response.');
  return { ...dto, description: dto.description ?? '', currentVersion,
    versions: versions.map(mapPlanVersion), draftVersion,
    isDraftOnly: !dto.currentVersion } as Plan;
}

export function mapTenant(dto: Dto): Tenant {
  if (!dto.tenant || !Array.isArray(dto.branches)) throw new Error('Incomplete tenant detail response.');
  return { ...dto.tenant, owner: dto.owner, ownerId: dto.owner?.id, branches: dto.branches,
    branchesCount: dto.branches.filter((branch: Dto) => branch.isActive).length } as Tenant;
}

export function mapInvoice(dto: Dto): Invoice {
  if (!Array.isArray(dto.lines) || !Array.isArray(dto.allocations) || !Array.isArray(dto.creditNotes) || !Number.isSafeInteger(dto.grossTotalPaisa)) {
    throw new Error('Incomplete invoice detail response.');
  }
  return { ...dto, totalPaisa: dto.grossTotalPaisa,
    lines: dto.lines.map((line: Dto) => ({ ...line, invoiceId: dto.id, allocatedPaidPaisa: line.settledPaisa })),
    allocations: dto.allocations.map((allocation: Dto) => ({ ...allocation, invoiceId: dto.id, tenantId: dto.tenantId,
      amountPaisa: allocation.netAllocatedPaisa, lineAllocations: { setupFeePaisa: allocation.setupFeePaisa,
        subscriptionPaisa: allocation.subscriptionPaisa, extraBranchPaisa: allocation.extraBranchPaisa } })),
    creditNotes: dto.creditNotes.map((note: Dto) => ({ ...note, invoiceId: dto.id, tenantId: dto.tenantId, issuedBy: note.issuedByName })),
  } as Invoice;
}

export function mapAccount(dto: Dto): PaymentAccount {
  return { ...dto, type: dto.accountType } as PaymentAccount;
}

export function mapAuditEvent(dto: Dto): PlatformAuditEvent {
  return { id: dto.id, timestamp: dto.timestamp, actorId: dto.actorId, actorName: dto.actorName,
    actorRole: dto.actorRole, action: dto.action, entity: dto.entity, entityId: dto.entityId,
    type: dto.eventType.toLowerCase(), details: dto.details ?? {} };
}
