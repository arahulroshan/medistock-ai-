import { useMemo, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import { StatusBadge } from '../components/NeonUI.tsx';
import type { ExpiryIntelligenceItem } from '../types.ts';

export function ExpiryView({ items }: { items: ExpiryIntelligenceItem[] }) {
  const [bucketFilter, setBucketFilter] = useState<string>('AT_RISK');

  const stats = useMemo(() => {
    const expired = items.filter((i) => i.expiry_bucket === 'Expired');
    const d30 = items.filter((i) => i.expiry_bucket === 'Within 30 Days');
    const d60 = items.filter((i) => i.expiry_bucket === 'Within 60 Days');
    const d90 = items.filter((i) => i.expiry_bucket === 'Within 90 Days');
    const totalWastageUnits = items.reduce((s, i) => s + i.potential_wastage_units, 0);
    const totalWastageValue = items.reduce((s, i) => s + i.potential_wastage_value, 0);
    return {
      expiredCount: expired.length,
      d30Count: d30.length,
      d60Count: d60.length,
      d90Count: d90.length,
      totalWastageUnits,
      totalWastageValue,
    };
  }, [items]);

  const filtered = useMemo(() => {
    if (bucketFilter === 'AT_RISK') {
      return items.filter((i) => i.expiry_bucket !== 'Safe (>90 Days)');
    }
    if (bucketFilter === 'ALL') return items;
    return items.filter((i) => i.expiry_bucket === bucketFilter);
  }, [items, bucketFilter]);

  return (
    <div className="space-y-6">
      {/* Expiry KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="neon-panel-critical rounded-xl p-4">
          <div className="text-xs text-[#F2FFF8]/80">Expired (Quarantined)</div>
          <div className="text-2xl font-extrabold font-display text-[#FF4D6D] neon-glow-text-critical mt-1 font-mono-tabular">
            {stats.expiredCount}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Transfers strictly blocked</div>
        </div>

        <div className="neon-panel-critical rounded-xl p-4">
          <div className="text-xs text-[#F2FFF8]/80">Within 30 Days</div>
          <div className="text-2xl font-extrabold font-display text-[#FF4D6D] mt-1 font-mono-tabular">
            {stats.d30Count}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Immediate FEFO priority</div>
        </div>

        <div className="neon-panel-gold rounded-xl p-4">
          <div className="text-xs text-[#F2FFF8]/80">Within 60 Days</div>
          <div className="text-2xl font-extrabold font-display text-[#FFD700] neon-glow-text-gold mt-1 font-mono-tabular">
            {stats.d60Count}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Rotation / swap review</div>
        </div>

        <div className="neon-panel rounded-xl p-4">
          <div className="text-xs text-[#91ADA0]">Within 90 Days</div>
          <div className="text-2xl font-extrabold font-display text-[#00D9A6] mt-1 font-mono-tabular">
            {stats.d90Count}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1">Scheduled shelf audit</div>
        </div>

        <div className="neon-panel-gold rounded-xl p-4">
          <div className="text-xs text-[#F2FFF8]/80">Projected Wastage Risk</div>
          <div className="text-2xl font-extrabold font-display text-[#FFD700] mt-1 font-mono-tabular">
            ${Math.round(stats.totalWastageValue).toLocaleString()}
          </div>
          <div className="text-[11px] text-[#91ADA0] mt-1 font-mono-tabular">
            {stats.totalWastageUnits} unconsumed units
          </div>
        </div>
      </div>

      {/* Safety Guard Banner */}
      <div className="neon-panel-static rounded-xl p-4 flex items-center gap-3">
        <ShieldAlert className="w-5 h-5 text-[#00FF9C] shrink-0" />
        <p className="text-xs text-[#F2FFF8]/90">
          Clinical Safety Protocol: Expired batches and batches with fewer than 21 days remaining
          shelf life are automatically excluded from hospital-to-hospital redistribution proposals.
        </p>
      </div>

      {/* Bucket Filter Buttons */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { key: 'AT_RISK', label: 'All At-Risk (<= 90d & Expired)' },
          { key: 'Expired', label: 'Expired' },
          { key: 'Within 30 Days', label: 'Within 30 Days' },
          { key: 'Within 60 Days', label: 'Within 60 Days' },
          { key: 'Within 90 Days', label: 'Within 90 Days' },
          { key: 'ALL', label: 'All Batches' },
        ].map((b) => (
          <button
            key={b.key}
            type="button"
            onClick={() => setBucketFilter(b.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
              bucketFilter === b.key
                ? 'bg-[#00FF9C]/20 text-[#00FF9C] border border-[#00FF9C]/55'
                : 'bg-[#091712] text-[#91ADA0] border border-[#00D9A6]/18 hover:text-[#F2FFF8]'
            }`}
          >
            {b.label}
          </button>
        ))}
      </div>

      {/* Batch Expiry Table */}
      <div className="neon-panel-static rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/20 bg-[#050D0B]/70 text-[11px] font-semibold text-[#91ADA0] uppercase">
                <th className="py-3 px-4">Medicine &amp; Batch</th>
                <th className="py-3 px-4">Facility</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4">Expiry Date</th>
                <th className="py-3 px-4">Window</th>
                <th className="py-3 px-4 text-right">Est. Wastage</th>
                <th className="py-3 px-4">Transfer Eligibility</th>
                <th className="py-3 px-4">Recommended Safe Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00D9A6]/10 text-sm">
              {filtered.map((item) => (
                <tr key={item.medicine_id} className="hover:bg-[#00FF9C]/[0.04] transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#F2FFF8]">{item.medicine_name}</div>
                    <div className="text-xs font-mono-tabular text-[#00D9A6]">
                      {item.batch_number} · {item.category}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs text-[#91ADA0]">{item.facility_name}</td>
                  <td className="py-3 px-4 text-right font-mono-tabular text-[#F2FFF8]">
                    {item.available_quantity}
                  </td>
                  <td className="py-3 px-4 font-mono-tabular text-xs text-[#F2FFF8]">
                    {item.expiry_date}
                    <div className="text-[11px] text-[#91ADA0]">
                      {item.days_until_expiry < 0
                        ? `${Math.abs(item.days_until_expiry)}d ago`
                        : `in ${item.days_until_expiry}d`}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <StatusBadge status={item.expiry_bucket} />
                  </td>
                  <td className="py-3 px-4 text-right font-mono-tabular">
                    <span
                      className={
                        item.potential_wastage_units > 0 ? 'text-[#FFD700] font-bold' : 'text-[#91ADA0]'
                      }
                    >
                      {item.potential_wastage_units} u
                    </span>
                    <div className="text-[11px] text-[#91ADA0]">
                      ${item.potential_wastage_value.toLocaleString()}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {item.transfer_eligible ? (
                      <span className="text-[#00FF9C] font-semibold">Eligible (&gt;=21d)</span>
                    ) : (
                      <span className="text-[#FF4D6D] font-semibold">Blocked</span>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs text-[#91ADA0] max-w-xs">
                    {item.recommended_action}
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
