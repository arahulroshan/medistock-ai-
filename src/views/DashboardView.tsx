import {
  Activity,
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  Clock,
  Layers,
  PackageCheck,
} from 'lucide-react';
import {
  DemandTrendChart,
  ExpiryMonitoringChart,
  FacilityComparisonChart,
  StockoutDistributionChart,
} from '../components/Charts.tsx';
import { AnimatedCounter, CircularGauge } from '../components/NeonUI.tsx';
import type { DashboardSummary } from '../types.ts';

export type NavTab =
  | 'dashboard'
  | 'inventory'
  | 'forecasting'
  | 'expiry'
  | 'redistribution'
  | 'procurement'
  | 'ai-assistant'
  | 'reports'
  | 'access';

export function DashboardView({
  summary,
  onNavigate,
}: {
  summary: DashboardSummary;
  onNavigate: (tab: NavTab) => void;
}) {
  const { kpis } = summary;
  const stockHealthPct =
    kpis.total_medicines_tracked > 0
      ? Math.round(
          ((kpis.total_medicines_tracked - kpis.critical_stockout_risks) /
            kpis.total_medicines_tracked) *
            100
        )
      : 100;

  return (
    <div className="space-y-6">
      {/* KPI Hero Grid (6 core metrics required + 2 financial intelligence readouts) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('access')}
          className="neon-panel rounded-xl p-4 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#91ADA0] mb-2">
            <span>Healthcare Facilities</span>
            <Building2 className="w-4 h-4 text-[#00D9A6]" />
          </div>
          <div className="text-3xl font-extrabold font-display text-[#00D9A6] neon-glow-text-teal">
            <AnimatedCounter value={kpis.total_facilities} />
          </div>
          <p className="text-xs text-[#91ADA0] mt-2">Active regional network</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="neon-panel rounded-xl p-4 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#91ADA0] mb-2">
            <span>Medicines Tracked</span>
            <Layers className="w-4 h-4 text-[#00FF9C]" />
          </div>
          <div className="text-3xl font-extrabold font-display text-[#00FF9C] neon-glow-text-emerald">
            <AnimatedCounter value={kpis.total_medicines_tracked} />
          </div>
          <p className="text-xs text-[#91ADA0] mt-2">
            Value ${Math.round(kpis.total_inventory_value).toLocaleString()}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('forecasting')}
          className="neon-panel-critical rounded-xl p-4 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#F2FFF8]/80 mb-2">
            <span>Critical Stockout Risks</span>
            <AlertTriangle className="w-4 h-4 text-[#FF4D6D]" />
          </div>
          <div className="text-3xl font-extrabold font-display text-[#FF4D6D] neon-glow-text-critical">
            <AnimatedCounter value={kpis.critical_stockout_risks} />
          </div>
          <p className="text-xs text-[#FF4D6D]/90 mt-2">Immediate mitigation needed</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('expiry')}
          className="neon-panel-gold rounded-xl p-4 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#F2FFF8]/85 mb-2">
            <span>Medicines Near Expiry</span>
            <Clock className="w-4 h-4 text-[#FFD700]" />
          </div>
          <div className="text-3xl font-extrabold font-display text-[#FFD700] neon-glow-text-gold">
            <AnimatedCounter value={kpis.medicines_near_expiry} />
          </div>
          <p className="text-xs text-[#FFD700]/85 mt-2">
            Risk exposure ${Math.round(kpis.potential_wastage_value).toLocaleString()}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('redistribution')}
          className="neon-panel rounded-xl p-4 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#91ADA0] mb-2">
            <span>Surplus Inventory</span>
            <PackageCheck className="w-4 h-4 text-[#39FF88]" />
          </div>
          <div className="text-3xl font-extrabold font-display text-[#39FF88] neon-glow-text-emerald">
            <AnimatedCounter value={kpis.available_surplus_units} />
          </div>
          <p className="text-xs text-[#91ADA0] mt-2">Redistributable units</p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('redistribution')}
          className="neon-panel-gold rounded-xl p-4 text-left cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs text-[#F2FFF8]/85 mb-2">
            <span>Pending Transfers</span>
            <ArrowRightLeft className="w-4 h-4 text-[#FFD700]" />
          </div>
          <div className="text-3xl font-extrabold font-display text-[#FFD700] neon-glow-text-gold">
            <AnimatedCounter value={kpis.pending_redistribution_requests} />
          </div>
          <p className="text-xs text-[#91ADA0] mt-2">Awaiting human sign-off</p>
        </button>
      </div>

      {/* Network Resilience Strip */}
      <div className="neon-panel-static rounded-xl p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <CircularGauge
            percent={stockHealthPct}
            label={`${stockHealthPct}%`}
            color={stockHealthPct >= 80 ? '#00FF9C' : '#FFD700'}
            size={68}
          />
          <div>
            <h3 className="font-display font-bold text-base text-[#F2FFF8]">
              Network Supply Continuity Index
            </h3>
            <p className="text-sm text-[#91ADA0]">
              {kpis.total_medicines_tracked - kpis.critical_stockout_risks} of{' '}
              {kpis.total_medicines_tracked} tracked batches operating above critical depletion threshold.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('redistribution')}
            className="neon-btn-primary px-4 py-2 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            Review Transfer Proposals
          </button>
          <button
            type="button"
            onClick={() => onNavigate('ai-assistant')}
            className="neon-btn-secondary px-4 py-2 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer"
          >
            Open AI Decision Assistant
          </button>
        </div>
      </div>

      {/* Primary Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 neon-panel-static rounded-xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-base text-[#F2FFF8]">
                Medicine Demand Trend &amp; ML Forecast
              </h3>
              <p className="text-xs text-[#91ADA0]">
                9-month historical network consumption with 60-day statistical projection
              </p>
            </div>
          </div>
          <div className="h-72">
            <DemandTrendChart data={summary.demand_trend} />
          </div>
        </div>

        <div className="lg:col-span-5 neon-panel-static rounded-xl p-5">
          <div className="mb-4">
            <h3 className="font-display font-bold text-base text-[#F2FFF8]">
              Stockout Risk by Therapeutic Category
            </h3>
            <p className="text-xs text-[#91ADA0]">
              Live batch classification across safety stock and depletion windows
            </p>
          </div>
          <div className="h-72">
            <StockoutDistributionChart data={summary.stockout_distribution} />
          </div>
        </div>
      </div>

      {/* Secondary Charts + Activity Timeline */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4 neon-panel-static rounded-xl p-5">
          <div className="mb-4">
            <h3 className="font-display font-bold text-base text-[#F2FFF8]">
              Expiry Monitoring Windows
            </h3>
            <p className="text-xs text-[#91ADA0]">
              30, 60, and 90-day shelf-life surveillance
            </p>
          </div>
          <div className="h-64">
            <ExpiryMonitoringChart buckets={summary.expiry_buckets} />
          </div>
        </div>

        <div className="lg:col-span-4 neon-panel-static rounded-xl p-5">
          <div className="mb-4">
            <h3 className="font-display font-bold text-base text-[#F2FFF8]">
              Facility-Wise Inventory Comparison
            </h3>
            <p className="text-xs text-[#91ADA0]">
              Total available units versus redistributable surplus
            </p>
          </div>
          <div className="h-64">
            <FacilityComparisonChart data={summary.facility_comparison} />
          </div>
        </div>

        <div className="lg:col-span-4 neon-panel-static rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display font-bold text-base text-[#F2FFF8]">
                Recent Alerts &amp; Activity Timeline
              </h3>
              <p className="text-xs text-[#91ADA0]">Live database audit trail</p>
            </div>
            <Activity className="w-4 h-4 text-[#00FF9C]" />
          </div>

          <div className="space-y-3 overflow-y-auto max-h-64 pr-1">
            {summary.recent_activities.map((item) => {
              const barColor =
                item.severity === 'critical'
                  ? 'bg-[#FF4D6D]'
                  : item.severity === 'warning'
                  ? 'bg-[#FFD700]'
                  : item.severity === 'success'
                  ? 'bg-[#00FF9C]'
                  : 'bg-[#00D9A6]';

              return (
                <div
                  key={item.id}
                  className="flex items-start gap-3 pb-3 border-b border-[#00D9A6]/12 last:border-b-0"
                >
                  <div className={`w-1.5 h-1.5 rounded-full mt-2 shrink-0 ${barColor}`} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-[#F2FFF8] leading-relaxed">{item.summary}</p>
                    <p className="text-[11px] text-[#91ADA0] mt-1">
                      {item.actor_name} · {item.action_type} ·{' '}
                      {new Date(item.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
