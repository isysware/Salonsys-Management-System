import React from 'react';
import { ShieldAlert } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

interface RequirePermissionProps {
  pageKey: string;
  action?: string;
  children: React.ReactNode;
}

export const RequirePermission: React.FC<RequirePermissionProps> = ({
  pageKey,
  action = 'view',
  children,
}) => {
  const { can } = useAuth();

  if (!can(pageKey, action)) {
    return (
      <div className="min-h-[60vh] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-3xl border border-rose-100 shadow-sm p-8 text-center">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-[#9D2558] flex items-center justify-center mx-auto mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900 mb-1.5">Access Restricted</h2>
          <p className="text-sm text-slate-500">
            Your account does not have permission to access this module ({pageKey}:{action}).
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};
