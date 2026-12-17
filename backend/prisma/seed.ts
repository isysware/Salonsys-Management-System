import { createHash, randomBytes } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import dotenv from 'dotenv';
import { PrismaClient, type ModulePermissionKey } from '@prisma/client';
import {
  APPROVED_COMMERCIAL_PLANS,
  BASELINE_ROLES,
  DEFAULT_BASELINE_SYSTEM_SETTINGS,
} from './seedConfig.js';
import { PORTAL_PAGE_REGISTRY } from '../src/modules/rbac/pageRegistry.js';

dotenv.config();

export interface BootstrapAdminEnv {
  email?: string;
  name?: string;
  username?: string;
  passwordHash?: string;
  inviteOnly?: string;
}

export interface SeedExecutionSummary {
  rolesEnsured: number;
  permissionsCreatedOrLocked: number;
  pagesEnsured: number;
  plansCreated: number;
  plansPreserved: number;
  systemSettingsAction: 'created' | 'preserved';
  superAdminBootstrap: 'created_active' | 'created_invited' | 'already_exists' | 'skipped_unconfigured';
  demoTenantsSeeded: 0;
}

const VALID_PASSWORD_HASH_PREFIXES = ['$argon2id$', '$argon2i$', '$2a$', '$2b$', '$2y$'];

export function isValidPasswordHash(hash: string): boolean {
  return (
    hash.length >= 32 &&
    VALID_PASSWORD_HASH_PREFIXES.some((prefix) => hash.startsWith(prefix))
  );
}

/**
 * Repeatable, non-destructive baseline seed.
 * - Preserves existing customized role permissions, settings, and plans.
 * - NEVER inserts demo salons, dummy invoices, payments, or mock collections.
 * - NEVER accepts plaintext bootstrap credentials.
 */
export async function runBaselineSeed(
  prisma: PrismaClient,
  bootstrapEnv: BootstrapAdminEnv = {
    email: process.env.SEED_BOOTSTRAP_ADMIN_EMAIL,
    name: process.env.SEED_BOOTSTRAP_ADMIN_NAME,
    username: process.env.SEED_BOOTSTRAP_ADMIN_USERNAME,
    passwordHash: process.env.SEED_BOOTSTRAP_ADMIN_PASSWORD_HASH,
    inviteOnly: process.env.SEED_BOOTSTRAP_INVITE_ONLY,
  }
): Promise<SeedExecutionSummary> {
  let rolesEnsured = 0;
  let permissionsCreatedOrLocked = 0;
  let pagesEnsured = 0;
  let plansCreated = 0;
  let plansPreserved = 0;

  // 1. Roles & Dynamic 8x7 Permission Matrix
  let superAdminRoleId: string | null = null;
  for (const roleDef of BASELINE_ROLES) {
    const role = await prisma.role.upsert({
      where: { code: roleDef.code },
      create: {
        code: roleDef.code,
        displayName: roleDef.displayName,
        description: roleDef.description,
        isSystemLocked: roleDef.isSystemLocked,
      },
      update: roleDef.isSystemLocked
        ? { isSystemLocked: true }
        : {},
    });
    rolesEnsured += 1;
    if (roleDef.code === 'SUPER_ADMIN') {
      superAdminRoleId = role.id;
    }

    const moduleEntries = Object.entries(roleDef.permissions) as Array<
      [
        ModulePermissionKey,
        {
          canView: boolean;
          canCreate: boolean;
          canEdit: boolean;
          canApprove: boolean;
          canRefund: boolean;
          canExport: boolean;
          canSettings: boolean;
        },
      ]
    >;

    for (const [moduleKey, perms] of moduleEntries) {
      await prisma.rolePermission.upsert({
        where: {
          roleId_module: {
            roleId: role.id,
            module: moduleKey,
          },
        },
        create: {
          roleId: role.id,
          module: moduleKey,
          ...perms,
        },
        // Protect root SUPER_ADMIN matrix; never overwrite admin customizations on other roles
        update: roleDef.isSystemLocked ? { ...perms } : {},
      });
      permissionsCreatedOrLocked += 1;
    }
  }

  // 1B. Central Page Permission Registry (24 active SaaS portal pages)
  for (const pageDef of PORTAL_PAGE_REGISTRY) {
    await prisma.pagePermissionDefinition.upsert({
      where: { pageKey: pageDef.pageKey },
      create: {
        pageKey: pageDef.pageKey,
        module: pageDef.module,
        submodule: pageDef.submodule,
        displayName: pageDef.displayName,
        description: pageDef.description,
        routePath: pageDef.routePath,
        parentPageKey: pageDef.parentPageKey,
        capabilityKeys: pageDef.capabilityKeys,
        supportedActions: [...pageDef.supportedActions],
        navGroupId: pageDef.navGroupId,
        navOrder: pageDef.navOrder,
        showInSidebar: pageDef.showInSidebar,
        isProtected: pageDef.isProtected,
      },
      update: {
        module: pageDef.module,
        submodule: pageDef.submodule,
        displayName: pageDef.displayName,
        description: pageDef.description,
        routePath: pageDef.routePath,
        parentPageKey: pageDef.parentPageKey,
        capabilityKeys: pageDef.capabilityKeys,
        supportedActions: [...pageDef.supportedActions],
        navGroupId: pageDef.navGroupId,
        navOrder: pageDef.navOrder,
        showInSidebar: pageDef.showInSidebar,
        isProtected: pageDef.isProtected,
      },
    });
    pagesEnsured += 1;
  }

  // 2. Default System Settings (create only if absent)
  const existingSettings = await prisma.systemSettings.findUnique({
    where: { singletonKey: DEFAULT_BASELINE_SYSTEM_SETTINGS.singletonKey },
  });
  let systemSettingsAction: 'created' | 'preserved' = 'preserved';
  if (!existingSettings) {
    await prisma.systemSettings.create({
      data: {
        singletonKey: DEFAULT_BASELINE_SYSTEM_SETTINGS.singletonKey,
        setupFeeRecognitionPolicy: DEFAULT_BASELINE_SYSTEM_SETTINGS.setupFeeRecognitionPolicy,
        companyProfileJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.companyProfileJson,
        regionalJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.regionalJson,
        taxAndDiscountsJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.taxAndDiscountsJson,
        billingDefaultsJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.billingDefaultsJson,
        invoicePreferencesJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.invoicePreferencesJson,
        paymentPreferencesJson: DEFAULT_BASELINE_SYSTEM_SETTINGS.paymentPreferencesJson,
        defaultReceivingAccountId: null,
      },
    });
    systemSettingsAction = 'created';
  }

  // 3. Approved SaaS Plans & Initial Immutable Version v1 (non-overwriting)
  for (const planDef of APPROVED_COMMERCIAL_PLANS) {
    const existingPlan = await prisma.plan.findUnique({
      where: { code: planDef.code },
    });

    if (existingPlan) {
      plansPreserved += 1;
      continue;
    }

    await prisma.$transaction(async (tx) => {
      const createdPlan = await tx.plan.create({
        data: {
          code: planDef.code,
          name: planDef.name,
          description: planDef.description,
          isArchived: false,
        },
      });

      const v = planDef.initialVersion;
      const version = await tx.planVersion.create({
        data: {
          planId: createdPlan.id,
          planCode: planDef.code,
          versionNumber: v.versionNumber,
          name: v.name,
          description: v.description,
          monthlyPricePaisa: v.monthlyPricePaisa,
          annualPricePaisa: v.annualPricePaisa,
          setupFeePaisa: v.setupFeePaisa,
          includedBranches: v.includedBranches,
          extraBranchMonthlyPricePaisa: v.extraBranchMonthlyPricePaisa,
          isPublished: true,
          isActive: true,
          effectiveFrom: new Date(`${v.effectiveFromIso}T00:00:00.000Z`),
          changeReason: 'Baseline commercial tier initialization',
          publishedAt: new Date(),
        },
      });

      await tx.planFeatureEntitlement.createMany({
        data: v.allowedModules.map((featureKey) => ({
          planVersionId: version.id,
          featureKey,
          isEnabled: true,
        })),
      });

      await tx.planUsageQuota.create({
        data: {
          planVersionId: version.id,
          maxBranches: v.maxBranches,
          maxStaff: v.maxStaff,
          maxDevices: v.maxDevices,
          isProvisional: v.isProvisionalQuotas,
        },
      });

      await tx.plan.update({
        where: { id: createdPlan.id },
        data: { currentVersionId: version.id },
      });

      await tx.planPublicationLog.create({
        data: {
          planId: createdPlan.id,
          planVersionId: version.id,
          versionNumber: v.versionNumber,
          effectiveFrom: new Date(`${v.effectiveFromIso}T00:00:00.000Z`),
          changeReason: 'Baseline commercial tier initialization',
        },
      });
    });

    plansCreated += 1;
  }

  // 4. Secure Initial Super Admin Bootstrap (Zero Demo Passwords)
  let superAdminBootstrap: SeedExecutionSummary['superAdminBootstrap'] = 'skipped_unconfigured';

  if (superAdminRoleId) {
    const existingSuperAdmin = await prisma.portalUser.findFirst({
      where: { roleId: superAdminRoleId, isProtected: true },
    });

    if (existingSuperAdmin) {
      superAdminBootstrap = 'already_exists';
    } else if (bootstrapEnv.email?.trim() && bootstrapEnv.username?.trim()) {
      const email = bootstrapEnv.email.trim().toLowerCase();
      const username = bootstrapEnv.username.trim().toLowerCase();
      const displayName = bootstrapEnv.name?.trim() || 'Super Administrator';
      const passwordHash = bootstrapEnv.passwordHash?.trim();
      const inviteOnly = bootstrapEnv.inviteOnly === 'true';

      if (passwordHash) {
        if (!isValidPasswordHash(passwordHash)) {
          throw new Error(
            '[Seed Security] SEED_BOOTSTRAP_ADMIN_PASSWORD_HASH must be an Argon2id or bcrypt hash. Plaintext credentials are forbidden.'
          );
        }

        await prisma.portalUser.create({
          data: {
            name: displayName,
            email,
            username,
            passwordHash,
            roleId: superAdminRoleId,
            status: 'ACTIVE',
            department: 'Executive Governance',
            mfaEnabled: false,
            isProtected: true,
          },
        });
        superAdminBootstrap = 'created_active';
      } else if (inviteOnly) {
        const rawInviteToken = randomBytes(32).toString('hex');
        const tokenHash = createHash('sha256').update(rawInviteToken).digest('hex');
        const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

        await prisma.$transaction(async (tx) => {
          const adminUser = await tx.portalUser.create({
            data: {
              name: displayName,
              email,
              username,
              passwordHash: null,
              roleId: superAdminRoleId,
              status: 'INVITED',
              department: 'Executive Governance',
              mfaEnabled: false,
              isProtected: true,
            },
          });

          await tx.userInvitation.create({
            data: {
              userId: adminUser.id,
              email,
              tokenHash,
              expiresAt,
            },
          });
        });

        console.info(
          `[Seed Bootstrap] Created protected Super Admin invitation for ${email}. A single-use activation token was generated and must be delivered through a secure bootstrap channel.`
        );
        superAdminBootstrap = 'created_invited';
      }
    }
  }

  return {
    rolesEnsured,
    permissionsCreatedOrLocked,
    pagesEnsured,
    plansCreated,
    plansPreserved,
    systemSettingsAction,
    superAdminBootstrap,
    demoTenantsSeeded: 0,
  };
}

async function main(): Promise<void> {
  if (!process.env.DATABASE_URL) {
    throw new Error('[Seed Blocked] DATABASE_URL is not configured. Refusing to seed.');
  }
  const prisma = new PrismaClient();
  try {
    const summary = await runBaselineSeed(prisma);
    console.info('[Seed Complete]', JSON.stringify(summary));
  } finally {
    await prisma.$disconnect();
  }
}

const isDirectExecution =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  main().catch((err) => {
    console.error('[Seed Failed]', err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
