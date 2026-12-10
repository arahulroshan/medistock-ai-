import { useState } from 'react';
import { ShoppingCart, Truck } from 'lucide-react';
import { StatusBadge } from '../components/NeonUI.tsx';
import type { ProcurementRecommendation, PurchaseOrder, UserRole } from '../types.ts';

export function ProcurementView({
  recommendations,
  orders,
  role,
  onCreateOrder,
  onUpdateOrderStatus,
}: {
  recommendations: ProcurementRecommendation[];
  orders: PurchaseOrder[];
  role: UserRole;
  onCreateOrder: (medicineId: string, quantity: number) => Promise<void>;
  onUpdateOrderStatus: (
    orderId: string,
    status: 'Pending' | 'In Transit' | 'Delivered' | 'Cancelled'
  ) => Promise<void>;
}) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const canManageOrders = role === 'Administrator' || role === 'Hospital Manager';

  const actionableRecs = recommendations.filter((r) => r.recommended_order_quantity > 0);
  const totalRecommendedSpend = actionableRecs.reduce((s, r) => s + r.estimated_order_cost, 0);

  const handleCreatePo = async (rec: ProcurementRecommendation) => {
    setErrorMsg(null);
    setBusyId(rec.medicine_id);
    try {
      await onCreateOrder(rec.medicine_id, rec.recommended_order_quantity);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to create purchase order.');
    } finally {
      setBusyId(null);
    }
  };

  const handleAdvanceStatus = async (
    orderId: string,
    status: 'In Transit' | 'Delivered' | 'Cancelled'
  ) => {
    setErrorMsg(null);
    setBusyId(orderId);
    try {
      await onUpdateOrderStatus(orderId, status);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update purchase order.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-[#FF4D6D]/15 border border-[#FF4D6D]/45 text-xs text-[#FF4D6D]">
          {errorMsg}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="neon-panel rounded-xl p-4">
          <div className="text-xs text-[#91ADA0]">Batches Needing Replenishment</div>
          <div className="text-2xl font-extrabold font-display text-[#00FF9C] neon-glow-text-emerald mt-1 font-mono-tabular">
            {actionableRecs.length}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Net of pending purchase orders</div>
        </div>

        <div className="neon-panel-gold rounded-xl p-4">
          <div className="text-xs text-[#F2FFF8]/85">Estimated Procurement Budget</div>
          <div className="text-2xl font-extrabold font-display text-[#FFD700] neon-glow-text-gold mt-1 font-mono-tabular">
            ${Math.round(totalRecommendedSpend).toLocaleString()}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">30-day demand + safety stock target</div>
        </div>

        <div className="neon-panel rounded-xl p-4">
          <div className="text-xs text-[#91ADA0]">Active Purchase Orders</div>
          <div className="text-2xl font-extrabold font-display text-[#00D9A6] mt-1 font-mono-tabular">
            {orders.filter((o) => o.status === 'Pending' || o.status === 'In Transit').length}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Automatically credited on delivery</div>
        </div>
      </div>

      {/* Procurement Recommendations Table */}
      <div className="neon-panel-static rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#00D9A6]/15 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShoppingCart className="w-4 h-4 text-[#00FF9C]" />
            <h3 className="font-display font-bold text-sm text-[#F2FFF8]">
              Intelligent Procurement Calculator
            </h3>
          </div>
          <span className="text-xs text-[#91ADA0]">
            Target = 30d ML Demand + Safety Stock − (Current + Pending POs)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/20 bg-[#050D0B]/70 text-[11px] font-semibold text-[#91ADA0] uppercase">
                <th className="py-3 px-4">Medicine &amp; Facility</th>
                <th className="py-3 px-4">Supplier &amp; Lead</th>
                <th className="py-3 px-4 text-right">Stock / Safety</th>
                <th className="py-3 px-4 text-right">30d Demand</th>
                <th className="py-3 px-4 text-right">Pending PO</th>
                <th className="py-3 px-4 text-right">Rec. Order Qty</th>
                <th className="py-3 px-4">Urgency</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00D9A6]/10 text-sm">
              {recommendations.map((rec) => (
                <tr key={rec.medicine_id} className="hover:bg-[#00FF9C]/[0.04] transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#F2FFF8]">{rec.medicine_name}</div>
                    <div className="text-xs text-[#91ADA0]">{rec.facility_name}</div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="text-[#F2FFF8]">{rec.supplier}</div>
                    <div className="text-[#91ADA0] font-mono-tabular">{rec.lead_time_days}d lead</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-[#F2FFF8]">
                    {rec.available_quantity}{' '}
                    <span className="text-xs text-[#91ADA0]">/ {rec.minimum_safety_stock}</span>
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-[#00D9A6]">
                    {rec.expected_30d_demand}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-[#FFD700]">
                    {rec.pending_po_quantity}
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    <div className="font-bold text-[#00FF9C]">{rec.recommended_order_quantity} u</div>
                    {rec.estimated_order_cost > 0 && (
                      <div className="text-[11px] text-[#91ADA0]">
                        ${rec.estimated_order_cost.toLocaleString()}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={rec.urgency} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    {rec.recommended_order_quantity > 0 ? (
                      <button
                        type="button"
                        disabled={busyId === rec.medicine_id}
                        onClick={() => handleCreatePo(rec)}
                        className="neon-btn-primary px-3 py-1.5 rounded-lg text-xs whitespace-nowrap cursor-pointer disabled:opacity-50"
                      >
                        {busyId === rec.medicine_id ? 'Creating...' : 'Generate PO'}
                      </button>
                    ) : (
                      <span className="text-xs text-[#91ADA0]">Covered</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Purchase Orders Tracker */}
      <div className="neon-panel-static rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#00D9A6]/15 flex items-center gap-2">
          <Truck className="w-4 h-4 text-[#FFD700]" />
          <h3 className="font-display font-bold text-sm text-[#F2FFF8]">
            Purchase Order Pipeline
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/20 bg-[#050D0B]/70 text-[11px] font-semibold text-[#91ADA0] uppercase">
                <th className="py-3 px-4">PO ID &amp; Medicine</th>
                <th className="py-3 px-4">Facility &amp; Supplier</th>
                <th className="py-3 px-4 text-right">Qty &amp; Cost</th>
                <th className="py-3 px-4">Expected Delivery</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00D9A6]/10 text-sm">
              {orders.map((po) => (
                <tr key={po.id} className="hover:bg-[#00FF9C]/[0.04]">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#F2FFF8]">{po.medicine_name}</div>
                    <div className="text-xs font-mono-tabular text-[#00D9A6]">
                      {po.id} · By {po.created_by}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="text-[#F2FFF8]">{po.facility_name}</div>
                    <div className="text-[#91ADA0]">{po.supplier}</div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    <div className="font-bold text-[#F2FFF8]">{po.ordered_quantity} u</div>
                    <div className="text-xs text-[#FFD700]">${po.estimated_cost.toLocaleString()}</div>
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-xs text-[#F2FFF8]">
                    {po.expected_delivery_date}
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={po.status} />
                  </td>
                  <td className="py-3 px-4 text-right">
                    {canManageOrders && (po.status === 'Pending' || po.status === 'In Transit') ? (
                      <div className="inline-flex items-center gap-2">
                        {po.status === 'Pending' && (
                          <button
                            type="button"
                            disabled={busyId === po.id}
                            onClick={() => handleAdvanceStatus(po.id, 'In Transit')}
                            className="neon-btn-secondary px-2.5 py-1 rounded text-xs cursor-pointer"
                          >
                            Mark In Transit
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busyId === po.id}
                          onClick={() => handleAdvanceStatus(po.id, 'Delivered')}
                          className="neon-btn-primary px-2.5 py-1 rounded text-xs cursor-pointer"
                        >
                          Receive Stock
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-[#91ADA0]">—</span>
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
