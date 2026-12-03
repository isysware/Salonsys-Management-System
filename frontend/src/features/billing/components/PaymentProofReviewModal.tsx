import React, { useState, useMemo } from 'react';
import {
  X,
  FileSearch,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RefreshCw,
  Building2,
  Calendar,
  CreditCard,
  DollarSign,
  Landmark,
  ShieldCheck,
  Receipt,
  User,
  Clock,
  ArrowRight,
  ExternalLink,
  Info,
  Layers,
  ChevronRight,
  AlertCircle,
  ShieldAlert,
} from 'lucide-react';
import { usePlatformStore } from '../../../store/PlatformStore';
import { PaymentProof, PaymentAccount, Invoice } from '../../../domain/types';
import { formatPKR, subtractPaisa, addPaisa } from '../../../domain/calculations/money';
import { formatDisplayDate } from '../../../domain/calculations/dates';
import {
  selectTenantOutstandingReceivablesPaisa,
  selectTenantAvailableAdvancePaisa,
} from '../../../domain/selectors';

export interface PaymentProofReviewModalProps {
  proof: PaymentProof | null;
  isOpen: boolean;
  onClose: () => void;
  onDecided?: (proofId: string, decision: 'VERIFIED' | 'REJECTED') => void;
}

const REJECTION_PRESETS = [
  'Transaction reference number not found in bank portal',
  'Transfer amount does not match billed invoice balance',
  'Payment credited to unrecognized or personal account',
  'Receipt slip is illegible, cropped, or blurry',
  'Duplicate proof submission for already credited payment',
];

export function PaymentProofReviewModal({
  proof,
  isOpen,
  onClose,
  onDecided,
}: PaymentProofReviewModalProps) {
  const { state, executeCommand } = usePlatformStore();

  // Zoom and rotation states for document inspection
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [rotation, setRotation] = useState<number>(0);
  const [imgError, setImgError] = useState<boolean>(!proof?.slipUrl);

  // Decision flow states
  const [isRejecting, setIsRejecting] = useState<boolean>(false);
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [decisionSuccess, setDecisionSuccess] = useState<'VERIFIED' | 'REJECTED' | null>(null);

  // Active receiving accounts
  const activeAccounts = useMemo(
    () => (state.accounts || []).filter((a) => a.isActive && a.type !== 'CLEARING'),
    [state.accounts]
  );

  // Pre-select matching account based on bank name in proof
  const initialAccountId = useMemo(() => {
    if (!proof) return activeAccounts[0]?.id || '';
    const bank = (proof.bankName || '').toLowerCase();
    const matched = activeAccounts.find((a) => {
      const accName = a.name.toLowerCase();
      const accBank = (a.bankName || '').toLowerCase();
      return (
        bank.includes(accName) ||
        (accBank && bank.includes(accBank)) ||
        (a.id === 'acc-meezan' && bank.includes('meezan')) ||
        (a.id === 'acc-hbl' && (bank.includes('hbl') || bank.includes('habib'))) ||
        (a.id === 'acc-jazzcash' && bank.includes('jazz')) ||
        (a.id === 'acc-easypaisa' && bank.includes('easy'))
      );
    });
    return matched ? matched.id : activeAccounts[0]?.id || '';
  }, [proof, activeAccounts]);

  const [selectedAccountId, setSelectedAccountId] = useState<string>(initialAccountId);

  // Update selected account when proof changes
  React.useEffect(() => {
    if (proof) {
      setSelectedAccountId(initialAccountId);
      setZoomLevel(1.0);
      setRotation(0);
      setImgError(!proof.slipUrl);
      setIsRejecting(false);
      setRejectionReason('');
      setErrorMessage(null);
      setDecisionSuccess(null);
      setIsSubmitting(false);
    }
  }, [proof, initialAccountId]);

  if (!isOpen || !proof) return null;

  const tenant = state.tenants.find((t) => t.id === proof.tenantId);
  const selectedAccount = state.accounts.find((a) => a.id === selectedAccountId);

  // Financial context for this tenant
  const tenantOutstandingPaisa = tenant
    ? selectTenantOutstandingReceivablesPaisa(state, tenant.id)
    : 0;
  const tenantAdvancePaisa = tenant ? selectTenantAvailableAdvancePaisa(state, tenant.id) : 0;

  // Invoices that will receive allocation upon verification
  const eligibleInvoices = (state.invoices || [])
    .filter(
      (inv) =>
        inv.tenantId === proof.tenantId &&
        inv.status !== 'VOIDED' &&
        inv.status !== 'DRAFT' &&
        inv.outstandingPaisa > 0
    )
    .sort((a, b) => (a.dueDate > b.dueDate ? 1 : -1));

  // Compute live allocation preview
  const allocationPreview = (() => {
    let remaining = proof.claimedAmountPaisa;
    const items: Array<{ invoice: Invoice; allocatedPaisa: number; willSettleFull: boolean }> = [];

    for (const inv of eligibleInvoices) {
      if (remaining <= 0) break;
      const alloc = Math.min(remaining, inv.outstandingPaisa);
      items.push({
        invoice: inv,
        allocatedPaisa: alloc,
        willSettleFull: alloc === inv.outstandingPaisa,
      });
      remaining = subtractPaisa(remaining, alloc);
    }

    const surplusPaisa = remaining;
    return { items, surplusPaisa };
  })();

  // Duplicate reference check for selected receiving account
  const hasReferenceCollision = (state.payments || []).some(
    (p) =>
      p.accountId === selectedAccountId &&
      p.referenceNumber.toLowerCase() === proof.referenceNumber.toLowerCase() &&
      p.status !== 'REVERSED'
  );

  // Zoom handlers
  const handleZoomIn = () => setZoomLevel((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100));
  const handleZoomOut = () => setZoomLevel((z) => Math.max(0.5, Math.round((z - 0.25) * 100) / 100));
  const handleResetZoom = () => {
    setZoomLevel(1.0);
    setRotation(0);
  };
  const handleRotate = () => setRotation((r) => (r + 90) % 360);

  // Handle Approve
  const handleApprove = () => {
    setErrorMessage(null);
    if (!selectedAccountId) {
      setErrorMessage('Please select an active receiving account to credit.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = executeCommand({
        type: 'VERIFY_PAYMENT_PROOF',
        payload: {
          proofId: proof.id,
          receivingAccountId: selectedAccountId,
          verifiedBy: 'Super Administrator',
        },
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Failed to approve payment proof.');
        setIsSubmitting(false);
        return;
      }

      setDecisionSuccess('VERIFIED');
      if (onDecided) onDecided(proof.id, 'VERIFIED');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Approval failed unexpectedly.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Reject
  const handleReject = () => {
    setErrorMessage(null);
    if (!rejectionReason || !rejectionReason.trim()) {
      setErrorMessage('Mandatory rejection reason is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = executeCommand({
        type: 'REJECT_PAYMENT_PROOF',
        payload: {
          proofId: proof.id,
          reason: rejectionReason.trim(),
          rejectedBy: 'Super Administrator',
        },
      });

      if (!res.success) {
        setErrorMessage(res.error || 'Failed to reject payment proof.');
        setIsSubmitting(false);
        return;
      }

      setDecisionSuccess('REJECTED');
      if (onDecided) onDecided(proof.id, 'REJECTED');
    } catch (err: unknown) {
      setErrorMessage(err instanceof Error ? err.message : 'Rejection failed unexpectedly.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/70 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-6xl bg-white rounded-3xl shadow-2xl border border-slate-200/90 overflow-hidden flex flex-col my-auto max-h-[92vh]">
        {/* Modal Top Bar */}
        <div className="flex items-center justify-between px-6 py-4 bg-slate-50/80 border-b border-slate-200 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#9D2558] to-[#601235] text-white flex items-center justify-center shadow-sm">
              <FileSearch className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                <span>Payment Proof Verification Desk</span>
                <span className="font-mono text-xs px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 font-semibold">
                  {proof.id}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Split-screen receipt inspection and double-entry ledger settlement
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold uppercase flex items-center gap-1.5 ${
                proof.status === 'VERIFIED'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : proof.status === 'REJECTED'
                  ? 'bg-rose-50 text-rose-800 border border-rose-200'
                  : 'bg-amber-50 text-amber-800 border border-amber-200'
              }`}
            >
              {proof.status === 'VERIFIED' ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
              ) : proof.status === 'REJECTED' ? (
                <XCircle className="w-3.5 h-3.5 text-rose-600" />
              ) : (
                <Clock className="w-3.5 h-3.5 text-amber-600" />
              )}
              <span>{proof.status.replace(/_/g, ' ')}</span>
            </span>

            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Modal Body: Split-Screen Layout */}
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto">
          {/* LEFT PANE (Cols 1-7): Bank Transfer Slip Inspection & Zoom */}
          <div className="lg:col-span-7 bg-slate-950 p-6 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-slate-800 min-h-[420px] select-none">
            {/* Document Viewer Toolbar */}
            <div className="flex items-center justify-between bg-slate-900/90 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-slate-800 text-slate-300 text-xs shadow-md mb-4">
              <div className="flex items-center gap-2 font-mono text-[11px] text-slate-400">
                <span>{`Zoom: ${Math.round(zoomLevel * 100)}%`}</span>
                <span>•</span>
                <span>Rot: {rotation}°</span>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleZoomOut}
                  title="Zoom Out"
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleZoomIn}
                  title="Zoom In"
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleRotate}
                  title="Rotate 90° Clockwise"
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer"
                >
                  <RotateCw className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={handleResetZoom}
                  title="Reset Zoom & Rotation"
                  className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white transition-colors cursor-pointer ml-1"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Document Canvas Display */}
            <div className="flex-1 flex items-center justify-center overflow-hidden relative min-h-[340px] p-2">
              <div
                style={{
                  transform: `scale(${zoomLevel}) rotate(${rotation}deg)`,
                  transition: 'transform 0.2s cubic-bezier(0.2, 0, 0, 1)',
                  transformOrigin: 'center center',
                }}
                className="max-w-md w-full shadow-2xl rounded-2xl overflow-hidden"
              >
                {proof.slipUrl && !imgError ? (
                  <img
                    src={proof.slipUrl}
                    alt={`Bank Slip for ${proof.referenceNumber}`}
                    onError={() => setImgError(true)}
                    className="w-full h-auto object-contain max-h-[460px] rounded-2xl bg-white"
                  />
                ) : null}

                {/* Simulated Bank Voucher Fallback Preview (clearly labeled DEMO, not real bank verification) */}
                {(!proof.slipUrl || imgError) && (
                  <div className="bg-white p-6 rounded-2xl border-2 border-amber-300/80 font-sans text-slate-800 shadow-xl space-y-4 relative overflow-hidden">
                    {/* DEMO Watermark Banner */}
                    <div className="bg-amber-500/10 border-b border-amber-300/50 -mx-6 -mt-6 px-6 py-2 flex items-center justify-between text-[10px] font-bold text-amber-800 uppercase tracking-wider">
                      <span className="flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                        <span>DEMO FALLBACK PREVIEW</span>
                      </span>
                      <span className="text-[9px] font-mono bg-amber-200/90 text-amber-950 px-2 py-0.5 rounded font-bold">
                        NOT A REAL BANK RECEIPT
                      </span>
                    </div>

                    {/* Bank Header */}
                    <div className="border-b-2 border-slate-800 pb-3 flex items-center justify-between">
                      <div>
                        <div className="text-base font-bold tracking-tight uppercase text-slate-900 flex items-center gap-2">
                          <span>{proof.bankName}</span>
                          <span className="text-[9px] px-1.5 py-0.2 rounded font-mono font-bold bg-slate-100 text-slate-600 border border-slate-300">
                            DEMO
                          </span>
                        </div>
                        <div className="text-[10px] font-bold tracking-widest text-[#9D2558] uppercase">
                          Simulated Funds Transfer Receipt (Demo Preview)
                        </div>
                      </div>
                      <div className="w-9 h-9 rounded-xl bg-slate-900 text-amber-400 flex items-center justify-center font-bold text-[10px] tracking-tight">
                        DEMO
                      </div>
                    </div>

                    {/* Voucher Details */}
                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Transaction Reference:</span>
                        <span className="font-mono font-bold text-slate-900">{proof.referenceNumber}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Date & Time:</span>
                        <span className="font-semibold text-slate-800">{proof.submittedAt}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Remitter (Salon):</span>
                        <span className="font-bold text-slate-900">{tenant?.name || proof.tenantId}</span>
                      </div>
                      <div className="flex justify-between py-1 border-b border-slate-100">
                        <span className="text-slate-500 font-medium">Beneficiary Account:</span>
                        <span className="font-semibold text-slate-800">iSysware Technologies (Pvt) Ltd</span>
                      </div>
                      <div className="flex justify-between py-1.5 bg-slate-50 px-2 rounded-lg">
                        <span className="font-bold text-slate-700">Amount Transferred:</span>
                        <span className="font-mono font-bold text-sm text-[#9D2558]">
                          {formatPKR(proof.claimedAmountPaisa)}
                        </span>
                      </div>
                    </div>

                    {/* Simulated Notice */}
                    <div className="pt-2 flex items-center justify-between text-[10px] text-slate-400 border-t border-slate-200">
                      <span className="text-amber-800 font-medium">Status: Simulated Proof (Demo Mode)</span>
                      <span className="font-mono text-slate-400">DEMO-{proof.id.slice(-6).toUpperCase()}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Info Tip */}
            <div className="text-[11px] text-slate-400 text-center pt-3 flex items-center justify-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-amber-400" />
              <span>Demo simulation: Fallback slip preview is for UI testing only, not real bank verification. Reconcile on corporate bank portal.</span>
            </div>
          </div>

          {/* RIGHT PANE (Cols 8-12): Metadata, Financial Impact & Decision Desk */}
          <div className="lg:col-span-5 p-6 space-y-5 overflow-y-auto bg-white flex flex-col justify-between">
            <div className="space-y-5">
              {/* Error Banner */}
              {errorMessage && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5 animate-in fade-in">
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="leading-relaxed font-medium">{errorMessage}</div>
                </div>
              )}

              {/* Reference Collision Alert */}
              {hasReferenceCollision && proof.status === 'PENDING_VERIFICATION' && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold">Duplicate Reference Warning:</strong> Reference{' '}
                    <span className="font-mono font-bold">{proof.referenceNumber}</span> is already recorded on this account. Confirm this is not a duplicate credit before approving.
                  </div>
                </div>
              )}

              {/* Decision Success Banner */}
              {decisionSuccess && (
                <div
                  className={`p-4 rounded-2xl border text-xs flex items-start gap-3 animate-in zoom-in-95 ${
                    decisionSuccess === 'VERIFIED'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-900'
                  }`}
                >
                  {decisionSuccess === 'VERIFIED' ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <div className="font-bold text-sm">
                      {decisionSuccess === 'VERIFIED'
                        ? 'Payment Proof Approved & Posted!'
                        : 'Payment Proof Rejected'}
                    </div>
                    <div className="mt-1 text-[11px] leading-relaxed">
                      {decisionSuccess === 'VERIFIED'
                        ? 'The claimed deposit has been posted to the selected account, invoices settled, and subscriber ledger synchronized.'
                        : 'The proof was rejected with the mandatory reason logged into the platform audit trail.'}
                    </div>
                  </div>
                </div>
              )}

              {/* 1. Claimed Amount Card */}
              <div className="p-5 rounded-2xl bg-gradient-to-br from-slate-50 to-slate-100/70 border border-slate-200 text-xs space-y-3">
                <div className="flex justify-between items-start">
                  <div>
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                      Claimed Deposit Amount
                    </span>
                    <div className="text-2xl font-bold text-[#9D2558] font-mono tabular-nums mt-0.5">
                      {formatPKR(proof.claimedAmountPaisa)}
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg text-xs font-bold font-mono bg-white border border-slate-200 text-slate-800">
                    {proof.bankName}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-slate-200 text-[11px]">
                  <div>
                    <span className="text-slate-400">Reference #:</span>
                    <div className="font-mono font-bold text-slate-900">{proof.referenceNumber}</div>
                  </div>
                  <div>
                    <span className="text-slate-400">Submitted:</span>
                    <div className="font-medium text-slate-800">{formatDisplayDate(proof.submittedAt.slice(0, 10))}</div>
                  </div>
                </div>
              </div>

              {/* 2. Salon Client & Ledger Status */}
              <div className="p-4 rounded-2xl bg-white border border-slate-200 text-xs space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500 font-medium">Salon Client (Payer):</span>
                  <span className="font-bold text-slate-900">{tenant?.name || proof.tenantId}</span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-slate-500">Current Outstanding Due:</span>
                  <span className="font-mono font-bold text-rose-700">
                    {formatPKR(tenantOutstandingPaisa)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-[11px]">
                  <span className="text-slate-500">Current Khata Advance Balance:</span>
                  <span className="font-mono font-bold text-emerald-700">
                    {formatPKR(tenantAdvancePaisa)}
                  </span>
                </div>
              </div>

              {/* 3. Automated Invoice Settlement Preview */}
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-700 flex items-center justify-between">
                  <span>Automated Invoice Allocation Preview:</span>
                  <span className="text-[10px] font-normal text-slate-500">
                    {allocationPreview.items.length} invoice(s) eligible
                  </span>
                </div>

                {allocationPreview.items.length === 0 ? (
                  <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
                    This client has no open invoices. The entire{' '}
                    <strong className="font-mono">{formatPKR(proof.claimedAmountPaisa)}</strong> will be credited to their <strong>Customer Advance Khata</strong> liability.
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    {allocationPreview.items.map(({ invoice, allocatedPaisa, willSettleFull }) => (
                      <div
                        key={invoice.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs"
                      >
                        <div>
                          <div className="font-bold text-slate-900 flex items-center gap-1.5">
                            <span>{invoice.invoiceNumber}</span>
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-200 text-slate-700 font-mono">
                              {invoice.purpose.replace(/_/g, ' ')}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Due {invoice.dueDate} • Balance: {formatPKR(invoice.outstandingPaisa)}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="font-mono font-bold text-emerald-700">
                            +{formatPKR(allocatedPaisa)}
                          </div>
                          <div className="text-[10px] font-bold text-slate-500">
                            {willSettleFull ? 'Settles in Full' : 'Partial Settlement'}
                          </div>
                        </div>
                      </div>
                    ))}

                    {allocationPreview.surplusPaisa > 0 && (
                      <div className="p-2.5 rounded-xl bg-purple-50 border border-purple-200 text-[11px] text-purple-900 flex justify-between items-center">
                        <span>Surplus credited to Customer Advance Khata:</span>
                        <span className="font-mono font-bold">
                          +{formatPKR(allocationPreview.surplusPaisa)}
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* 4. Receiving Account Selection (for PENDING proofs) */}
              {proof.status === 'PENDING_VERIFICATION' && !isRejecting && (
                <div className="space-y-1.5 pt-1">
                  <label className="text-xs font-bold text-slate-700">
                    Deposit to Receiving Account:
                  </label>
                  <select
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#9D2558]/30 font-medium"
                  >
                    {activeAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name} ({acc.accountNumberMasked}) • Bal: {formatPKR(acc.balancePaisa)}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* 5. Reject Form (when Reject button clicked) */}
              {isRejecting && proof.status === 'PENDING_VERIFICATION' && (
                <div className="p-4 rounded-2xl bg-rose-50/70 border border-rose-200 space-y-3 animate-in fade-in">
                  <div className="text-xs font-bold text-rose-900 flex items-center justify-between">
                    <span>Mandatory Rejection Reason:</span>
                    <button
                      type="button"
                      onClick={() => setIsRejecting(false)}
                      className="text-[11px] text-slate-500 hover:text-slate-700"
                    >
                      Cancel
                    </button>
                  </div>

                  {/* Preset Buttons */}
                  <div className="flex flex-wrap gap-1.5">
                    {REJECTION_PRESETS.map((preset, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setRejectionReason(preset)}
                        className="px-2 py-1 rounded-lg text-[10px] font-medium bg-white border border-rose-200 text-rose-900 hover:bg-rose-100 transition-colors text-left"
                      >
                        {preset}
                      </button>
                    ))}
                  </div>

                  <textarea
                    rows={2}
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="Enter explicit reason for rejecting this payment proof..."
                    className="w-full px-3 py-2 rounded-xl border border-rose-300 bg-white text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-rose-400 resize-none font-medium"
                  />

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setIsRejecting(false)}
                      className="px-3 py-1.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleReject}
                      disabled={isSubmitting || !rejectionReason.trim()}
                      className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-sm transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                    >
                      {isSubmitting ? 'Rejecting...' : 'Confirm Rejection'}
                    </button>
                  </div>
                </div>
              )}

              {/* 6. Past Decision Info (if already decided) */}
              {proof.status !== 'PENDING_VERIFICATION' && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                  <div className="font-bold text-slate-900 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>Audit Decision Record</span>
                  </div>
                  <div className="text-[11px] text-slate-600 space-y-1">
                    <div>
                      Decided By: <strong className="text-slate-800">{proof.verifiedBy || 'Super Administrator'}</strong>
                    </div>
                    {proof.verifiedAt && (
                      <div>
                        Decided At: <strong className="text-slate-800">{proof.verifiedAt}</strong>
                      </div>
                    )}
                    {proof.rejectionReason && (
                      <div className="pt-1 text-rose-800 bg-rose-50 p-2 rounded-lg border border-rose-200">
                        <strong>Rejection Reason:</strong> {proof.rejectionReason}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Decision Actions */}
            <div className="pt-4 border-t border-slate-200 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Close
              </button>

              {proof.status === 'PENDING_VERIFICATION' && !isRejecting && !decisionSuccess && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsRejecting(true)}
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-xl border border-rose-300 text-rose-700 hover:bg-rose-50 text-xs font-bold transition-colors cursor-pointer"
                  >
                    Reject Proof
                  </button>

                  <button
                    type="button"
                    onClick={handleApprove}
                    disabled={isSubmitting || !selectedAccountId}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 text-white text-xs font-bold shadow-sm hover:opacity-95 transition-opacity disabled:opacity-50 cursor-pointer flex items-center gap-1.5"
                  >
                    {isSubmitting ? (
                      <span>Processing...</span>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Approve & Credit to Ledger</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
