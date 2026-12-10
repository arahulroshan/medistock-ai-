import { useState } from 'react';
import { Cpu, TrendingUp } from 'lucide-react';
import { ForecastTrajectoryChart } from '../components/Charts.tsx';
import { CircularGauge, StatusBadge } from '../components/NeonUI.tsx';
import type { StockoutForecast } from '../types.ts';

export function ForecastingView({ forecasts }: { forecasts: StockoutForecast[] }) {
  const [selectedId, setSelectedId] = useState<string>(forecasts[0]?.medicine_id ?? '');
  const selected = forecasts.find((f) => f.medicine_id === selectedId) ?? forecasts[0];

  if (!selected) {
    return (
      <div className="neon-panel-static rounded-xl p-8 text-center text-[#91ADA0]">
        No forecast series available. Add medicine inventory batches to run regression forecasting.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Methodology Distinction Header */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="neon-panel-static rounded-xl p-5">
          <div className="flex items-center gap-2.5 mb-2">
            <Cpu className="w-4 h-4 text-[#00FF9C]" />
            <h3 className="font-display font-bold text-sm text-[#00FF9C]">
              Statistical ML Regression Model (9-Month History)
            </h3>
          </div>
          <p className="text-xs text-[#91ADA0] leading-relaxed">
            Fits Ordinary Least Squares (OLS) linear trend and exponential smoothing over historical
            facility consumption records, projecting dynamic daily depletion, R² fit score, and
            logistic shortage probability.
          </p>
        </div>

        <div className="neon-panel-static rounded-xl p-5">
          <div className="flex items-center gap-2.5 mb-2">
            <TrendingUp className="w-4 h-4 text-[#FFD700]" />
            <h3 className="font-display font-bold text-sm text-[#FFD700]">
              Rule-Based Baseline Estimate (Static Formula)
            </h3>
          </div>
          <p className="text-xs text-[#91ADA0] leading-relaxed">
            Computes deterministic Days of Stock Remaining = Current Stock / Static Daily Avg and
            Reorder Point = (Daily Avg × Lead Time) + Minimum Safety Stock for transparent audit
            comparison.
          </p>
        </div>
      </div>

      {/* Selected Medicine Deep-Dive + 30-Day ML Trajectory */}
      <div className="neon-panel-static rounded-xl p-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#00D9A6]/15">
          <div>
            <div className="text-xs text-[#00D9A6] font-mono-tabular">
              {selected.medicine_id} · {selected.batch_number} · {selected.facility_name}
            </div>
            <h3 className="font-display text-xl font-bold text-[#F2FFF8] mt-1">
              {selected.medicine_name}
            </h3>
          </div>
          <div className="flex items-center gap-4">
            <select
              value={selected.medicine_id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="neon-input rounded-lg px-3 py-2 text-sm max-w-xs"
            >
              {forecasts.map((f) => (
                <option key={f.medicine_id} value={f.medicine_id}>
                  {f.medicine_name} — {f.facility_name} ({f.ml_shortage_probability}% risk)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-5">
          {/* Metrics comparison */}
          <div className="lg:col-span-5 space-y-4">
            <div className="flex items-center gap-4 p-4 rounded-xl bg-[#050D0B]/70 border border-[#00FF9C]/20">
              <CircularGauge
                percent={selected.ml_shortage_probability}
                label={`${selected.ml_shortage_probability}%`}
                color={
                  selected.ml_shortage_probability >= 75
                    ? '#FF4D6D'
                    : selected.ml_shortage_probability >= 45
                    ? '#FFD700'
                    : '#00FF9C'
                }
                size={74}
              />
              <div>
                <div className="text-xs text-[#91ADA0]">ML Shortage Probability</div>
                <div className="mt-1">
                  <StatusBadge status={selected.ml_risk_category} />
                </div>
                <div className="text-xs text-[#91ADA0] mt-1.5 font-mono-tabular">
                  R² Fit: {selected.ml_r_squared} · Volatility: {(selected.ml_demand_volatility * 100).toFixed(1)}%
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3.5 rounded-xl bg-[#050D0B]/60 border border-[#00FF9C]/20">
                <div className="text-[11px] text-[#00FF9C] font-semibold">ML Forecasted Runway</div>
                <div className="text-2xl font-bold font-mono-tabular text-[#F2FFF8] mt-1">
                  {selected.ml_days_remaining}d
                </div>
                <div className="text-[11px] text-[#91ADA0] mt-1">
                  Stockout: {selected.ml_expected_stockout_date}
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#050D0B]/60 border border-[#FFD700]/25">
                <div className="text-[11px] text-[#FFD700] font-semibold">Rule-Based Runway</div>
                <div className="text-2xl font-bold font-mono-tabular text-[#F2FFF8] mt-1">
                  {selected.rule_based_days_remaining}d
                </div>
                <div className="text-[11px] text-[#91ADA0] mt-1">
                  Reorder Pt: {selected.rule_based_reorder_point} units
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#050D0B]/60 border border-[#00D9A6]/20">
                <div className="text-[11px] text-[#91ADA0]">ML Daily Demand</div>
                <div className="text-lg font-bold font-mono-tabular text-[#00FF9C] mt-1">
                  {selected.ml_predicted_daily_demand}/day
                </div>
                <div className="text-[11px] text-[#91ADA0] mt-1">
                  Slope: {selected.ml_trend_slope >= 0 ? '+' : ''}
                  {selected.ml_trend_slope}/day
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-[#050D0B]/60 border border-[#00D9A6]/20">
                <div className="text-[11px] text-[#91ADA0]">Recommended Reorder</div>
                <div className="text-lg font-bold font-mono-tabular text-[#FFD700] mt-1">
                  {selected.ml_recommended_reorder_date}
                </div>
                <div className="text-[11px] text-[#91ADA0] mt-1">
                  Lead time: {selected.lead_time_days} days
                </div>
              </div>
            </div>
          </div>

          {/* 30-day Demand Projection Graph */}
          <div className="lg:col-span-7">
            <h4 className="font-display font-semibold text-sm text-[#F2FFF8] mb-3">
              30-Day ML Demand Forecast &amp; Confidence Interval
            </h4>
            <div className="h-72">
              <ForecastTrajectoryChart forecast={selected} />
            </div>
          </div>
        </div>
      </div>

      {/* Full Forecast Matrix Table */}
      <div className="neon-panel-static rounded-xl overflow-hidden">
        <div className="p-4 border-b border-[#00D9A6]/15 flex items-center justify-between">
          <h3 className="font-display font-bold text-sm text-[#F2FFF8]">
            Network-Wide Stockout Forecast Matrix (ML vs Rule-Based)
          </h3>
          <span className="text-xs text-[#91ADA0]">Click any row to inspect trajectory</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/20 bg-[#050D0B]/70 text-[11px] font-semibold text-[#91ADA0] uppercase">
                <th className="py-3 px-4">Medicine &amp; Facility</th>
                <th className="py-3 px-4 text-right">Stock</th>
                <th className="py-3 px-4 text-right">Rule Runway</th>
                <th className="py-3 px-4 text-right">ML Runway</th>
                <th className="py-3 px-4 text-right">ML Daily Demand</th>
                <th className="py-3 px-4 text-right">Shortage Prob.</th>
                <th className="py-3 px-4">Stockout Date</th>
                <th className="py-3 px-4">Reorder By</th>
                <th className="py-3 px-4">ML Risk</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00D9A6]/10 text-sm">
              {forecasts.map((f) => {
                const isSelected = f.medicine_id === selected.medicine_id;
                return (
                  <tr
                    key={f.medicine_id}
                    onClick={() => setSelectedId(f.medicine_id)}
                    className={`cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#00FF9C]/10'
                        : 'hover:bg-[#00FF9C]/[0.04]'
                    }`}
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#F2FFF8]">{f.medicine_name}</div>
                      <div className="text-xs text-[#91ADA0]">{f.facility_name}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-[#F2FFF8]">
                      {f.available_quantity}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-[#91ADA0]">
                      {f.rule_based_days_remaining}d
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-bold text-[#00FF9C]">
                      {f.ml_days_remaining}d
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-[#F2FFF8]">
                      {f.ml_predicted_daily_demand}/d
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-bold text-[#FFD700]">
                      {f.ml_shortage_probability}%
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#F2FFF8]">
                      {f.ml_expected_stockout_date}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#00D9A6]">
                      {f.ml_recommended_reorder_date}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={f.ml_risk_category} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
