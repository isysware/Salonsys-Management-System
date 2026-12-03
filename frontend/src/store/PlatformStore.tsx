/**
 * SalonSys SaaS Platform Portal — Centralized State Context & Provider
 * 
 * Versioned localStorage persistence for demo state simulation.
 * Falls back safely to deterministic seed state on schema changes or corruption.
 */

import React, { createContext, useContext, useReducer, useEffect, useMemo, useCallback, useRef } from 'react';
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

const STORAGE_KEY = 'salonsys_platform_state_v2';

export interface PlatformContextValue {
  state: PlatformState;
  dispatch: React.Dispatch<PlatformAction>;
  executeCommand: (action: PlatformAction) => CommandResult;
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

function loadPersistedState(): PlatformState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getInitialPlatformState();

    const parsed = JSON.parse(raw);
    // Basic schema sanity check
    if (
      Array.isArray(parsed.tenants) &&
      Array.isArray(parsed.subscriptions) &&
      Array.isArray(parsed.invoices) &&
      Array.isArray(parsed.payments) &&
      Array.isArray(parsed.accounts) &&
      Array.isArray(parsed.accountLedgerEntries)
    ) {
      // Backwards-compatible migration: ensure plans and refunds arrays exist
      if (!Array.isArray(parsed.plans) || parsed.plans.length === 0) {
        parsed.plans = JSON.parse(JSON.stringify(SEED_PLANS));
      }
      if (!Array.isArray(parsed.refunds)) {
        parsed.refunds = [];
      }
      if (!parsed.systemSettings) {
        parsed.systemSettings = JSON.parse(JSON.stringify(DEFAULT_SYSTEM_SETTINGS));
      }
      if (!Array.isArray(parsed.portalUsers) || parsed.portalUsers.length === 0) {
        parsed.portalUsers = JSON.parse(JSON.stringify(DEFAULT_PORTAL_USERS));
      }
      if (!parsed.rolePermissions) {
        parsed.rolePermissions = JSON.parse(JSON.stringify(DEFAULT_ROLE_PERMISSIONS));
      }
      if (!parsed.currentPortalUser) {
        parsed.currentPortalUser = JSON.parse(JSON.stringify(DEFAULT_PORTAL_USERS[0]));
      }
      if (!Array.isArray(parsed.infrastructureProviders) || parsed.infrastructureProviders.length === 0) {
        parsed.infrastructureProviders = JSON.parse(JSON.stringify(DEFAULT_INFRASTRUCTURE_PROVIDERS));
      }
      if (!Array.isArray(parsed.hostingEnvironments) || parsed.hostingEnvironments.length === 0) {
        parsed.hostingEnvironments = JSON.parse(JSON.stringify(DEFAULT_HOSTING_ENVIRONMENTS));
      }
      if (!Array.isArray(parsed.salonDomains) || parsed.salonDomains.length === 0) {
        parsed.salonDomains = JSON.parse(JSON.stringify(DEFAULT_SALON_DOMAINS));
      }
      if (!Array.isArray(parsed.infrastructureLogs) || parsed.infrastructureLogs.length === 0) {
        parsed.infrastructureLogs = JSON.parse(JSON.stringify(DEFAULT_INFRASTRUCTURE_LOGS));
      }
      return parsed as PlatformState;
    }
    return getInitialPlatformState();
  } catch {
    return getInitialPlatformState();
  }
}

export interface PlatformProviderProps {
  children?: React.ReactNode;
  initialState?: PlatformState;
}

export const PlatformProvider: React.FC<PlatformProviderProps> = ({
  children,
  initialState: initialPropState,
}) => {
  const [state, dispatch] = useReducer(platformReducer, null, () => initialPropState || loadPersistedState());
  const latestStateRef = useRef<PlatformState>(state);

  // Synchronize latestStateRef when state updates from re-render
  useEffect(() => {
    latestStateRef.current = state;
  }, [state]);

  // Synchronize with localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in constrained environments
    }
  }, [state]);

  const executeCommand = useCallback(
    (action: PlatformAction): CommandResult => {
      const timestamp = new Date().toISOString();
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
    [dispatch]
  );

  const value = useMemo<PlatformContextValue>(() => {
    return {
      state,
      dispatch,
      executeCommand,
      resetDemoData: () => executeCommand({ type: 'RESET_DEMO_DATA' }),
      advanceDemoDays: (days: number) => executeCommand({ type: 'ADVANCE_SIMULATION_DAYS', payload: { days } }),
      setDemoDate: (newDate: string) => executeCommand({ type: 'SET_SIMULATION_DATE', payload: { newDate } }),
      evaluateLifecycle: (asOfDate?: string) =>
        executeCommand({ type: 'EVALUATE_SUBSCRIPTION_LIFECYCLE', payload: { asOfDate } }),
    };
  }, [state, executeCommand]);

  return <PlatformContext.Provider value={value}>{children}</PlatformContext.Provider>;
};

export function usePlatformStore(): PlatformContextValue {
  const context = useContext(PlatformContext);
  if (!context) {
    throw new Error('usePlatformStore must be used within a PlatformProvider');
  }
  return context;
}
