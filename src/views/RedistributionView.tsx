import { useState } from 'react';
import { ArrowRight, CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react';
import { StatusBadge } from '../components/NeonUI.tsx';
import type {
  RedistributionRecommendation,
  RedistributionRequest,
  UserRole,
} from '../types.ts';

export function RedistributionView({
  recommendations,
  requests,
  role,
  onCreateProposal,
  onUpdateStatus,
}: {
  recommendations: RedistributionRecommendation[];
  requests: RedistributionRequest[];
  role: UserRole;
  onCreateProposal: (rec: RedistributionRecommendation, qty: number) => Promise<void>;
  onUpdateStatus: (id: string, status: 'Approved' | 'Rejected' | 'Completed') => Promise<void>;
}) {
  const [customQuantities, setCustomQuantities] = useState<Record<string, number>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const canApprove = role === 'Administrator' || role === 'Hospital Manager';

  const handlePropose = async (rec: RedistributionRecommendation) => {
    setActionError(null);
    setBusyId(rec.recommendation_id);
    try {
      const qty = customQuantities[rec.recommendation_id] ?? rec.recommended_quantity;
      await onCreateProposal(rec, qty);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to create proposal.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDecision = async (
    id: string,
    status: 'Approved' | 'Rejected' | 'Completed'
  ) => {
    setActionError(null);
    setBusyId(id);
    try {
      await onUpdateStatus(id, status);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Unable to update transfer status.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {actionError && (
        <div className="p-3.5 rounded-xl bg-[#FF4D6D]/15 border border-[#FF4D6D]/45 text-xs text-[#FF4D6D]">
          {actionError}
        </div>
      )}

      {/* Matching Recommendations */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-lg font-bold text-[#F2FFF8]">
              AI-Matched Hospital Redistribution Opportunities
            </h3>
            <p className="text-xs text-[#91ADA0]">
              Protects donor safety stock + 7-day buffer, verifies cold-chain capability, and blocks
              batches expiring within 21 days.
            </p>
          </div>
          <span className="text-xs font-mono-tabular text-[#00FF9C]">
            {recommendations.length} optimal matches found
          </span>
        </div>

        {recommendations.length === 0 ? (
          <div className="neon-panel-static rounded-xl p-8 text-center text-[#91ADA0]">
            No cross-facility stock imbalances currently require redistribution.
          </div>
        ) : (
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {recommendations.map((rec) => {
              const qtyValue = customQuantities[rec.recommendation_id] ?? rec.recommended_quantity;
              const donorAfter = rec.donor_available - qtyValue;
              return (
                <div key={rec.recommendation_id} className="neon-panel rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <h4 className="font-display font-bold text-base text-[#F2FFF8]">
                          {rec.medicine_name}
                        </h4>
                        <div className="text-xs text-[#91ADA0] mt-0.5">
                          {rec.category} · Transit ~{rec.transport_hours}h · Donor Expiry{' '}
                          {rec.donor_expiry_date} ({rec.donor_days_until_expiry}d)
                        </div>
                      </div>
                      <StatusBadge status={rec.priority} />
                    </div>

                    {/* Donor -> Receiver transfer visualization */}
                    <div className="grid grid-cols-1 sm:grid-cols-11 items-center gap-2 p-3 rounded-lg bg-[#050D0B]/70 border border-[#00D9A6]/18">
                      <div className="sm:col-span-5">
                        <div className="text-[11px] text-[#00FF9C] font-semibold">Donor (Surplus)</div>
                        <div className="text-xs font-semibold text-[#F2FFF8] truncate">
                          {rec.donor_facility_name}
                        </div>
                        <div className="text-xs font-mono-tabular text-[#91ADA0] mt-0.5">
                          {rec.donor_available} u → {donorAfter} u (Safety {rec.donor_safety_stock})
                        </div>
                      </div>

                      <div className="sm:col-span-1 flex justify-center">
                        <ArrowRight className="w-4 h-4 text-[#00FF9C]" />
                      </div>

                      <div className="sm:col-span-5">
                        <div className="text-[11px] text-[#FF4D6D] font-semibold">
                          Receiver ({rec.receiver_days_remaining}d left)
                        </div>
                        <div className="text-xs font-semibold text-[#F2FFF8] truncate">
                          {rec.receiver_facility_name}
                        </div>
                        <div className="text-xs font-mono-tabular text-[#91ADA0] mt-0.5">
                          {rec.receiver_available} u → {rec.receiver_available + qtyValue} u (Safety{' '}
                          {rec.receiver_safety_stock})
                        </div>
                      </div>
                    </div>

                    <p className="text-xs text-[#91ADA0] leading-relaxed">{rec.explanation}</p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#00D9A6]/15">
                    <div className="flex items-center gap-2">
                      <label className="text-xs text-[#91ADA0]">Transfer Qty:</label>
                      <input
                        type="number"
                        min={1}
                        max={rec.transferable_quantity}
                        value={qtyValue}
                        onChange={(e) =>
                          setCustomQuantities({
                            ...customQuantities,
                            [rec.recommendation_id]: Math.max(
                              1,
                              Math.min(rec.transferable_quantity, Number(e.target.value) || 1)
                            ),
                          })
                        }
                        className="neon-input w-20 rounded-lg px-2.5 py-1 text-xs font-mono-tabular"
                      />
                      <span className="text-[11px] text-[#91ADA0]">
                        Max safe: {rec.transferable_quantity}
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === rec.recommendation_id}
                      onClick={() => handlePropose(rec)}
                      className="neon-btn-primary px-4 py-2 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {busyId === rec.recommendation_id ? 'Submitting...' : 'Create Transfer Proposal'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Authorized Human Approval Queue */}
      <div className="neon-panel-static rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#00D9A6]/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#FFD700]" />
            <h3 className="font-display font-bold text-sm text-[#F2FFF8]">
              Authorized Redistribution Approval Queue
            </h3>
          </div>
          <span className="text-xs text-[#91ADA0]">
            {canApprove
              ? 'Approval authority active: approving executes live facility stock transfer'
              : 'Inventory Officer view: Hospital Manager or Administrator approval required'}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/20 bg-[#050D0B]/70 text-[11px] font-semibold text-[#91ADA0] uppercase">
                <th className="py-3 px-4">Request ID &amp; Medicine</th>
                <th className="py-3 px-4">Route (Donor → Receiver)</th>
                <th className="py-3 px-4 text-right">Qty</th>
                <th className="py-3 px-4">Logistics</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Authorization</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00D9A6]/10 text-sm">
              {requests.map((req) => (
                <tr key={req.id} className="hover:bg-[#00FF9C]/[0.04] transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#F2FFF8]">{req.medicine_name}</div>
                    <div className="text-xs font-mono-tabular text-[#00D9A6]">
                      {req.id} · By {req.requested_by}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="text-[#00FF9C]">{req.donor_facility_name}</div>
                    <div className="text-[#91ADA0]">→ {req.receiver_facility_name}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular font-bold text-[#F2FFF8]">
                    {req.quantity}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#91ADA0]">
                    <div className="inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#00D9A6]" />
                      {req.transport_hours}h transit
                    </div>
                    <div>Exp: {req.expiry_date}</div>
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={req.status} />
                    {req.approved_by && (
                      <div className="text-[11px] text-[#91ADA0] mt-1">By {req.approved_by}</div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-right">
                    {req.status === 'Pending' && canApprove ? (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleDecision(req.id, 'Approved')}
                          className="neon-btn-primary inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Approve &amp; Transfer
                        </button>
                        <button
                          type="button"
                          disabled={busyId === req.id}
                          onClick={() => handleDecision(req.id, 'Rejected')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs bg-[#FF4D6D]/15 text-[#FF4D6D] border border-[#FF4D6D]/40 hover:bg-[#FF4D6D]/25 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          Reject
                        </button>
                      </div>
                    ) : req.status === 'Approved' && canApprove ? (
                      <button
                        type="button"
                        disabled={busyId === req.id}
                        onClick={() => handleDecision(req.id, 'Completed')}
                        className="neon-btn-secondary px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                      >
                        Mark Delivered
                      </button>
                    ) : (
                      <span className="text-xs text-[#91ADA0]">
                        {req.status === 'Pending' ? 'Requires Manager/Admin' : 'Finalized'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
