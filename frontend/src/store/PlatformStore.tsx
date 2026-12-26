import React, { createContext, useContext, useReducer, useEffect, useMemo, useCallback, useRef, useState } from 'react';
import { PlatformState } from '../domain/selectors';
import { PlatformAction } from './platformActions';
import { platformReducer, getInitialPlatformState } from './platformReducer';
import { CommandResult } from '../domain/types';
import { SEED_PLANS } from '../domain/constants/plans';
import { DEFAULT_SYSTEM_SETTINGS } from '../domain/constants/systemSettings';
import { DEFAULT_PORTAL_USERS, DEFAULT_ROLE_PERMISSIONS } from '../domain/constants/portalUsers';
import {
  DEFAULT_INFRASTRUCTURE_PROVIDERS,
  DEFAULT_HOSTING_ENVIRONMENTS,
  DEFAULT_SALON_DOMAINS,
  DEFAULT_INFRASTRUCTURE_LOGS,
} from '../domain/constants/infrastructure';
import { plansApi, tenantsApi, subscriptionsApi, settingsApi, auditApi } from '../api/domain';
import { invoicesApi, paymentsApi, paymentProofsApi, accountsApi } from '../api/finance';
import { rbacApi } from '../api/rbac';
import { api } from '../api/client';
import { mapTenant, mapInvoice, mapAccount, mapAuditEvent, type Dto } from '../api/liveModels';
import { useOptionalAuth } from '../context/AuthContext';

export interface PlatformContextValue {
  state: PlatformState;
  isLoading: boolean;
  loadErrors: string[];
  dispatch: React.Dispatch<PlatformAction>;
  executeCommand: (action: PlatformAction) => CommandResult;
  refreshFromBackend: () => Promise<void>;
  resetDemoData: () => void;
  advanceDemoDays: (days: number) => void;
  setDemoDate: (date: string) => void;
  evaluateLifecycle: (asOfDate?: string) => CommandResult;
}

const PlatformContext = createContext<PlatformContextValue | null>(null);

/**
 * Pure sequential command processor for executing multiple commands against successive states.
 */
export function executeSequentialCommands(
  initialState: PlatformState,
  actions: PlatformAction[]
): {
  finalState: PlatformState;
  results: CommandResult[];
} {
  let currentState = initialState;
  const results: CommandResult[] = [];

  for (const action of actions) {
    const timestamp = new Date().toISOString();
    try {
      currentState = platformReducer(currentState, action);
      results.push({
        success: true,
        message: `Command '${action.type}' executed successfully.`,
        actionType: action.type,
        timestamp,
      });
    } catch (err: unknown) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      results.push({
        success: false,
        error: errorMsg,
        actionType: action.type,
        timestamp,
      });
    }
  }

  return { finalState: currentState, results };
}

export function createEmptyLiveState(): PlatformState {
  const currentDate = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return {
    tenants: [], subscriptions: [], invoices: [], payments: [], paymentProofs: [], customerAdvances: {},
    refunds: [], accounts: [], accountLedgerEntries: [], auditEvents: [], plans: [], portalUsers: [], expenses: [],
    customGLAccounts: [], infrastructureProviders: [], hostingEnvironments: [], salonDomains: [], infrastructureLogs: [],
    simulationSettings: { currentDate, baselineDate: currentDate, gracePeriodDays: 3, invoiceLeadDays: 7 },
  };
}

export interface PlatformProviderProps {
  children?: React.ReactNode;
  initialState?: PlatformState;
}

export const PlatformProvider: React.FC<PlatformProviderProps> = ({
  children,
  initialState: initialPropState,
}) => {
  const [state, dispatch] = useReducer(
    platformReducer,
    null,
    () =>
      initialPropState ||
      (typeof process !== 'undefined' && Boolean(process.env?.VITEST)
        ? getInitialPlatformState()
        : createEmptyLiveState()),
  );
  const latestStateRef = useRef<PlatformState>(state);

  // Synchronize latestStateRef when state updates from re-render
  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  const auth = useOptionalAuth();
  const [isLoading, setIsLoading] = useState(!initialPropState);
  const [loadErrors, setLoadErrors] = useState<string[]>([]);
  const refreshGeneration = useRef(0);
  const refreshFromBackend = useCallback(async () => {
    if (initialPropState || !auth?.isAuthenticated) return;
    const generation = ++refreshGeneration.current;
    setIsLoading(true);
    const jobs: Array<{ name: string; run: () => Promise<Partial<PlatformState>> }> = [];
    const add = (name: string, page: string, run: () => Promise<Partial<PlatformState>>) => {
      if (auth.can(page)) jobs.push({ name, run });
    };
    add('Plans', 'plans_catalogue', async () => ({ plans: await plansApi.list() }));
    add('Tenants', 'tenants_directory', async () => {
      const rows = await tenantsApi.list();
      const tenants = await Promise.all(rows.map(async row => mapTenant(await tenantsApi.get(row.id) as Dto)));
      return { tenants };
    });
    add('Subscriptions', 'subscriptions_register', async () => {
      const rows = await subscriptionsApi.list();
      const subscriptions = await Promise.all(rows.map(async row => {
        const detail = await subscriptionsApi.get(row.id) as Dto;
        const change = detail.scheduledChanges?.find((item: Dto) => item.status === 'PENDING');
        return { ...detail.subscription, priceHistory: detail.priceHistory,
          temporaryDiscount: detail.temporaryDiscounts?.find((item: Dto) => item.isActive),
          ...(change?.targetPlanCode ? { scheduledPlanCode: change.targetPlanCode, scheduledPlanVersionId: change.targetPlanVersionId,
            scheduledEffectiveDate: change.effectiveDate, scheduledReason: change.reason } : {}) };
      }));
      return { subscriptions };
    });
    add('Invoices', 'invoice_center', async () => {
      const rows = await invoicesApi.list();
      return { invoices: await Promise.all(rows.map(async row => mapInvoice(await invoicesApi.get(row.id) as Dto))) };
    });
    add('Payments', 'invoice_center', async () => ({ payments: await paymentsApi.list() as PlatformState['payments'] }));
    add('Payment proofs', 'payment_proofs', async () => ({ paymentProofs: (await paymentProofsApi.list()).map(row => ({ ...row, verifiedBy: row.verifiedByName })) as PlatformState['paymentProofs'] }));
    add('Accounts', 'payment_accounts', async () => {
      const accounts = (await accountsApi.list()).map(mapAccount);
      const ledgers = await Promise.all(accounts.map(async account => {
        const { ledger } = await api.get<{ ledger: Dto }>(`/api/v1/accounts/${account.id}/ledger`);
        return ledger.entries.map((entry: Dto) => ({ ...entry, accountId: account.id, type: entry.entryType, actor: entry.actorName }));
      }));
      return { accounts, accountLedgerEntries: ledgers.flat() };
    });
    add('Settings', 'settings_center', async () => ({ systemSettings: await settingsApi.get() as PlatformState['systemSettings'] }));
    add('Users', 'portal_users', async () => ({ portalUsers: await rbacApi.getUsers() as unknown as PlatformState['portalUsers'] }));
    add('Audit', 'audit_center', async () => ({ auditEvents: (await auditApi.list()).map(mapAuditEvent) }));
    const results = await Promise.allSettled(jobs.map(job => job.run()));
    if (generation !== refreshGeneration.current) return;
    const patch: Partial<PlatformState> = {};
    const errors: string[] = [];
    results.forEach((result, index) => {
      if (result.status === 'fulfilled') Object.assign(patch, result.value);
      else errors.push(jobs[index].name + ': ' + (result.reason instanceof Error ? result.reason.message : 'Loading failed'));
    });
    patch.currentPortalUser = { ...auth.user, name: auth.user!.fullName, role: auth.user!.roleCode } as PlatformState['currentPortalUser'];
    dispatch({ type: 'HYDRATE_FROM_BACKEND', payload: patch });
    setLoadErrors(errors);
    setIsLoading(false);
  }, [initialPropState, auth?.user, auth?.can]);

  useEffect(() => {
    void refreshFromBackend();
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => void refreshFromBackend(), 50); };
    window.addEventListener('salonsys:mutation', refresh);
    return () => { ++refreshGeneration.current; clearTimeout(timer); window.removeEventListener('salonsys:mutation', refresh); };
  }, [refreshFromBackend]);

  const executeCommand = useCallback(
    (action: PlatformAction): CommandResult => {
      const timestamp = new Date().toISOString();
      if (!initialPropState) return { success: false, actionType: action.type, timestamp, error: 'Business changes require a backend operation.' };
      try {
        // Evaluate against the latest committed/in-flight sequential state
        const nextState = platformReducer(latestStateRef.current, action);
        latestStateRef.current = nextState;

        // Atomically commit the exact validated transition to context
        dispatch({
          type: 'COMMIT_VALIDATED_STATE',
          payload: { nextState, actionType: action.type, timestamp },
        });

        return {
          success: true,
          message: `Command '${action.type}' executed successfully.`,
          actionType: action.type,
          timestamp,
        };
      } catch (err: unknown) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        return {
          success: false,
          error: errorMsg,
          actionType: action.type,
          timestamp,
        };
      }
    },
    [dispatch, initialPropState]
  );

  const value = useMemo<PlatformContextValue>(() => {
    return {
      state,
      isLoading,
      loadErrors,
      dispatch: initialPropState ? dispatch : () => { throw new Error('Live business state is read-only.'); },
      executeCommand,
      refreshFromBackend,
      resetDemoData: () => executeCommand({ type: 'RESET_DEMO_DATA' }),
      advanceDemoDays: (days: number) => executeCommand({ type: 'ADVANCE_SIMULATION_DAYS', payload: { days } }),
      setDemoDate: (newDate: string) => executeCommand({ type: 'SET_SIMULATION_DATE', payload: { newDate } }),
      evaluateLifecycle: (asOfDate?: string) =>
        executeCommand({ type: 'EVALUATE_SUBSCRIPTION_LIFECYCLE', payload: { asOfDate } }),
    };
  }, [state, executeCommand, refreshFromBackend, isLoading, loadErrors, initialPropState]);

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
};

export function usePlatformStore(): PlatformContextValue {
  const context = useContext(PlatformContext);
  if (!context) {
    throw new Error('usePlatformStore must be used within a PlatformProvider');
  }
  return context;
}
