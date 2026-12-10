import { FileDown, FileSpreadsheet } from 'lucide-react';
import { downloadCsvReport, downloadPdfReport } from '../utils/exports.ts';
import type {
  ExpiryIntelligenceItem,
  MedicineBatch,
  ProcurementRecommendation,
  RedistributionRequest,
  StockoutForecast,
} from '../types.ts';

export function ReportsView({
  medicines,
  forecasts,
  expiryItems,
  redistributions,
  procurement,
}: {
  medicines: MedicineBatch[];
  forecasts: StockoutForecast[];
  expiryItems: ExpiryIntelligenceItem[];
  redistributions: RedistributionRequest[];
  procurement: ProcurementRecommendation[];
}) {
  const reports = [
    {
      id: 'inventory',
      title: 'Inventory Master Report',
      description:
        'Complete batch-level inventory across all healthcare facilities, safety stock levels, suppliers, and storage requirements.',
      recordCount: medicines.length,
      exportCsv: () =>
        downloadCsvReport(
          'medistock_inventory_report',
          [
            'ID',
            'Medicine',
            'Category',
            'Batch',
            'Facility',
            'Quantity',
            'Safety Stock',
            'Daily Avg',
            'Days Left',
            'Expiry Date',
            'Supplier',
            'Status',
          ],
          medicines.map((m) => [
            m.id,
            m.medicine_name,
            m.category,
            m.batch_number,
            m.facility_name,
            m.available_quantity,
            m.minimum_safety_stock,
            m.daily_avg_consumption,
            m.days_of_stock_remaining,
            m.expiry_date,
            m.supplier,
            m.status,
          ])
        ),
      exportPdf: () =>
        downloadPdfReport(
          'Inventory Master Report',
          'Multi-Facility Medicine Stock & Safety Threshold Ledger',
          'medistock_inventory_report',
          ['ID', 'Medicine', 'Batch', 'Facility', 'Qty', 'Safety', 'Daily', 'Expiry', 'Status'],
          medicines.map((m) => [
            m.id,
            m.medicine_name,
            m.batch_number,
            m.facility_name,
            m.available_quantity,
            m.minimum_safety_stock,
            m.daily_avg_consumption,
            m.expiry_date,
            m.status,
          ]),
          [
            { label: 'Total Batches', value: String(medicines.length) },
            {
              label: 'Critical Risks',
              value: String(medicines.filter((m) => m.status === 'Critical').length),
            },
            {
              label: 'Total Units',
              value: medicines.reduce((s, m) => s + m.available_quantity, 0).toLocaleString(),
            },
          ]
        ),
    },
    {
      id: 'forecasting',
      title: 'Stockout Prediction Report',
      description:
        'Compares OLS linear regression ML demand predictions, shortage probabilities, and reorder dates against rule-based baselines.',
      recordCount: forecasts.length,
      exportCsv: () =>
        downloadCsvReport(
          'medistock_stockout_prediction_report',
          [
            'ID',
            'Medicine',
            'Facility',
            'Stock',
            'Rule Days Left',
            'ML Days Left',
            'ML Daily Demand',
            'Shortage Prob %',
            'Expected Stockout',
            'Recommended Reorder',
            'ML Risk',
          ],
          forecasts.map((f) => [
            f.medicine_id,
            f.medicine_name,
            f.facility_name,
            f.available_quantity,
            f.rule_based_days_remaining,
            f.ml_days_remaining,
            f.ml_predicted_daily_demand,
            f.ml_shortage_probability,
            f.ml_expected_stockout_date,
            f.ml_recommended_reorder_date,
            f.ml_risk_category,
          ])
        ),
      exportPdf: () =>
        downloadPdfReport(
          'AI Stockout Prediction Report',
          'Statistical Regression Forecast vs Rule-Based Baseline',
          'medistock_stockout_prediction_report',
          [
            'Medicine',
            'Facility',
            'Stock',
            'Rule (d)',
            'ML (d)',
            'Prob %',
            'Stockout',
            'Reorder By',
            'Risk',
          ],
          forecasts.map((f) => [
            f.medicine_name,
            f.facility_name,
            f.available_quantity,
            f.rule_based_days_remaining,
            f.ml_days_remaining,
            `${f.ml_shortage_probability}%`,
            f.ml_expected_stockout_date,
            f.ml_recommended_reorder_date,
            f.ml_risk_category,
          ]),
          [
            { label: 'Models Evaluated', value: String(forecasts.length) },
            {
              label: 'Critical (>=78% Prob)',
              value: String(forecasts.filter((f) => f.ml_risk_category === 'Critical').length),
            },
          ]
        ),
    },
    {
      id: 'expiry',
      title: 'Expiry Intelligence Report',
      description:
        '30, 60, and 90-day shelf-life monitoring, projected unconsumed wastage valuation, and quarantined batch records.',
      recordCount: expiryItems.length,
      exportCsv: () =>
        downloadCsvReport(
          'medistock_expiry_report',
          [
            'ID',
            'Medicine',
            'Batch',
            'Facility',
            'Qty',
            'Expiry Date',
            'Days Left',
            'Window',
            'Wastage Units',
            'Wastage Value',
            'Recommended Action',
          ],
          expiryItems.map((e) => [
            e.medicine_id,
            e.medicine_name,
            e.batch_number,
            e.facility_name,
            e.available_quantity,
            e.expiry_date,
            e.days_until_expiry,
            e.expiry_bucket,
            e.potential_wastage_units,
            e.potential_wastage_value,
            e.recommended_action,
          ])
        ),
      exportPdf: () =>
        downloadPdfReport(
          'Expiry Intelligence Report',
          'Batch Shelf-Life Surveillance & Wastage Mitigation',
          'medistock_expiry_report',
          ['Medicine', 'Batch', 'Facility', 'Expiry', 'Window', 'Wastage (u)', 'Value ($)', 'Action'],
          expiryItems.map((e) => [
            e.medicine_name,
            e.batch_number,
            e.facility_name,
            e.expiry_date,
            e.expiry_bucket,
            e.potential_wastage_units,
            `$${e.potential_wastage_value}`,
            e.recommended_action.slice(0, 48),
          ]),
          [
            {
              label: 'Total Wastage Risk',
              value: `$${Math.round(
                expiryItems.reduce((s, e) => s + e.potential_wastage_value, 0)
              ).toLocaleString()}`,
            },
            {
              label: 'Expiring <= 60d',
              value: String(
                expiryItems.filter(
                  (e) =>
                    e.expiry_bucket === 'Within 30 Days' ||
                    e.expiry_bucket === 'Within 60 Days' ||
                    e.expiry_bucket === 'Expired'
                ).length
              ),
            },
          ]
        ),
    },
    {
      id: 'redistribution',
      title: 'Smart Redistribution Report',
      description:
        'Audit log of all hospital-to-hospital transfer proposals, donor safety buffers, transit hours, and human authorization statuses.',
      recordCount: redistributions.length,
      exportCsv: () =>
        downloadCsvReport(
          'medistock_redistribution_report',
          [
            'Request ID',
            'Medicine',
            'Donor Facility',
            'Receiver Facility',
            'Quantity',
            'Transit Hours',
            'Expiry Date',
            'Status',
            'Requested By',
            'Approved By',
          ],
          redistributions.map((r) => [
            r.id,
            r.medicine_name,
            r.donor_facility_name,
            r.receiver_facility_name,
            r.quantity,
            r.transport_hours,
            r.expiry_date,
            r.status,
            r.requested_by,
            r.approved_by ?? 'Pending',
          ])
        ),
      exportPdf: () =>
        downloadPdfReport(
          'Smart Redistribution Report',
          'Inter-Hospital Medicine Transfer & Authorization Audit',
          'medistock_redistribution_report',
          ['ID', 'Medicine', 'Donor', 'Receiver', 'Qty', 'Transit', 'Status', 'Approver'],
          redistributions.map((r) => [
            r.id,
            r.medicine_name,
            r.donor_facility_name,
            r.receiver_facility_name,
            r.quantity,
            `${r.transport_hours}h`,
            r.status,
            r.approved_by ?? 'Pending',
          ]),
          [
            { label: 'Total Requests', value: String(redistributions.length) },
            {
              label: 'Pending Approval',
              value: String(redistributions.filter((r) => r.status === 'Pending').length),
            },
          ]
        ),
    },
    {
      id: 'procurement',
      title: 'Intelligent Procurement Report',
      description:
        'Recommended supplier purchase quantities accounting for ML 30-day demand, lead time, safety stock, and pending POs.',
      recordCount: procurement.length,
      exportCsv: () =>
        downloadCsvReport(
          'medistock_procurement_report',
          [
            'Medicine',
            'Facility',
            'Supplier',
            'Lead Time (d)',
            'Current Stock',
            'Safety Stock',
            '30d Demand',
            'Pending PO',
            'Recommended Order',
            'Est. Cost',
            'Urgency',
          ],
          procurement.map((p) => [
            p.medicine_name,
            p.facility_name,
            p.supplier,
            p.lead_time_days,
            p.available_quantity,
            p.minimum_safety_stock,
            p.expected_30d_demand,
            p.pending_po_quantity,
            p.recommended_order_quantity,
            p.estimated_order_cost,
            p.urgency,
          ])
        ),
      exportPdf: () =>
        downloadPdfReport(
          'Intelligent Procurement Report',
          'Supplier Replenishment Schedule Net of Pending Orders',
          'medistock_procurement_report',
          ['Medicine', 'Facility', 'Supplier', 'Stock', '30d Dem.', 'Pending PO', 'Order Qty', 'Cost', 'Urgency'],
          procurement.map((p) => [
            p.medicine_name,
            p.facility_name,
            p.supplier,
            p.available_quantity,
            p.expected_30d_demand,
            p.pending_po_quantity,
            p.recommended_order_quantity,
            `$${p.estimated_order_cost}`,
            p.urgency,
          ]),
          [
            {
              label: 'Actionable Lines',
              value: String(procurement.filter((p) => p.recommended_order_quantity > 0).length),
            },
            {
              label: 'Est. Total Spend',
              value: `$${Math.round(
                procurement.reduce((s, p) => s + p.estimated_order_cost, 0)
              ).toLocaleString()}`,
            },
          ]
        ),
    },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
      {reports.map((rep) => (
        <div key={rep.id} className="neon-panel rounded-xl p-5 flex flex-col justify-between gap-5">
          <div>
            <div className="flex items-center justify-between text-xs text-[#00D9A6] mb-2">
              <span className="font-mono-tabular">{rep.recordCount} records ready</span>
            </div>
            <h3 className="font-display text-base font-bold text-[#F2FFF8] mb-2">{rep.title}</h3>
            <p className="text-xs text-[#91ADA0] leading-relaxed">{rep.description}</p>
          </div>

          <div className="flex items-center gap-3 pt-3 border-t border-[#00D9A6]/15">
            <button
              type="button"
              onClick={rep.exportCsv}
              className="neon-btn-secondary flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#00FF9C]" />
              Export CSV
            </button>
            <button
              type="button"
              onClick={rep.exportPdf}
              className="neon-btn-primary flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs cursor-pointer"
            >
              <FileDown className="w-3.5 h-3.5" />
              Export PDF
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
