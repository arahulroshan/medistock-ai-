import { db } from './db.ts';
import {
  addDaysIso,
  computeForecastForMedicine,
  computeStockStatus,
  daysBetweenIso,
  todayIso,
  type MedicineRow,
} from './ml.ts';
import type {
  ActivityLog,
  DashboardSummary,
  ExpiryIntelligenceItem,
  MedicineBatch,
  ProcurementRecommendation,
  RedistributionRecommendation,
} from '../src/types.ts';

interface FacilityRow {
  id: string;
  name: string;
  city: string;
  type: string;
  bed_capacity: number;
  cold_chain_capable: number;
  transport_zone: string;
  created_at: string;
}

export function enrichMedicineRow(m: MedicineRow): MedicineBatch {
  const today = todayIso();
  const daysUntilExpiry = daysBetweenIso(today, m.expiry_date);
  const daysRemaining =
    m.daily_avg_consumption > 0
      ? Number((m.available_quantity / m.daily_avg_consumption).toFixed(1))
      : 999;

  return {
    ...m,
    days_of_stock_remaining: daysRemaining,
    days_until_expiry: daysUntilExpiry,
    status: computeStockStatus(
      m.available_quantity,
      m.minimum_safety_stock,
      m.daily_avg_consumption,
      daysUntilExpiry
    ),
  };
}

export function getExpiryIntelligence(): ExpiryIntelligenceItem[] {
  const meds = db.prepare('SELECT * FROM medicines ORDER BY expiry_date ASC').all() as MedicineRow[];
  const today = todayIso();

  return meds.map((m) => {
    const daysUntil = daysBetweenIso(today, m.expiry_date);
    let bucket: ExpiryIntelligenceItem['expiry_bucket'] = 'Safe (>90 Days)';
    if (daysUntil < 0) bucket = 'Expired';
    else if (daysUntil <= 30) bucket = 'Within 30 Days';
    else if (daysUntil <= 60) bucket = 'Within 60 Days';
    else if (daysUntil <= 90) bucket = 'Within 90 Days';

    const effectiveDays = Math.max(0, daysUntil);
    const consumable = Math.floor(effectiveDays * m.daily_avg_consumption);
    const wastageUnits = daysUntil < 0 ? m.available_quantity : Math.max(0, m.available_quantity - consumable);
    const wastageValue = Number((wastageUnits * m.unit_cost).toFixed(2));
    const transferEligible = daysUntil >= 21 && m.available_quantity > m.minimum_safety_stock;

    let action = 'Normal FEFO (First-Expired, First-Out) dispensing.';
    if (daysUntil < 0) {
      action = 'Quarantine immediately and schedule certified pharmaceutical disposal. Transfer strictly blocked.';
    } else if (daysUntil <= 30) {
      action =
        wastageUnits > 0
          ? `High wastage risk (${wastageUnits} units). Prioritize immediate internal FEFO consumption or vendor return-credit; do not transfer externally.`
          : 'Dispense prior to newer batches via priority FEFO protocol.';
    } else if (daysUntil <= 60) {
      action =
        wastageUnits > 0
          ? `Evaluate redistribution of up to ${wastageUnits} surplus units to high-consumption partner facilities while >= 21 days shelf-life remains.`
          : 'Monitor weekly consumption velocity under FEFO schedule.';
    } else if (daysUntil <= 90) {
      action = 'Flag batch for upcoming 90-day rotation audit.';
    }

    return {
      medicine_id: m.id,
      medicine_name: m.medicine_name,
      category: m.category,
      batch_number: m.batch_number,
      facility_id: m.facility_id,
      facility_name: m.facility_name,
      available_quantity: m.available_quantity,
      daily_avg_consumption: m.daily_avg_consumption,
      expiry_date: m.expiry_date,
      days_until_expiry: daysUntil,
      expiry_bucket: bucket,
      projected_consumable_before_expiry: consumable,
      potential_wastage_units: wastageUnits,
      potential_wastage_value: wastageValue,
      transfer_eligible: transferEligible,
      recommended_action: action,
    };
  });
}

function estimateTransportHours(zoneA: string, zoneB: string): number {
  if (zoneA === zoneB) return 1.5;
  if ((zoneA === 'Zone A' && zoneB === 'Zone B') || (zoneA === 'Zone B' && zoneB === 'Zone A')) {
    return 2.8;
  }
  return 4.2;
}

export function computeRedistributionRecommendations(): RedistributionRecommendation[] {
  const meds = db.prepare('SELECT * FROM medicines').all() as MedicineRow[];
  const facilities = db.prepare('SELECT * FROM facilities').all() as FacilityRow[];
  const facMap = new Map(facilities.map((f) => [f.id, f]));
  const today = todayIso();

  // Group batches by medicine_name
  const byName = new Map<string, MedicineRow[]>();
  for (const m of meds) {
    const arr = byName.get(m.medicine_name) ?? [];
    arr.push(m);
    byName.set(m.medicine_name, arr);
  }

  const recommendations: RedistributionRecommendation[] = [];

  for (const [medName, group] of byName.entries()) {
    // Identify receivers: Critical or Warning stock (days remaining <= 12 or qty < safety_stock)
    const receivers = group.filter((m) => {
      const daysExp = daysBetweenIso(today, m.expiry_date);
      if (daysExp < 0) return false;
      const daysRem = m.daily_avg_consumption > 0 ? m.available_quantity / m.daily_avg_consumption : 999;
      return daysRem <= 12 || m.available_quantity < m.minimum_safety_stock;
    });

    // Identify donors: Surplus above safety_stock + 7-day buffer AND expiry >= 21 days (NEVER expired or near-expired!)
    const donors = group.filter((m) => {
      const daysExp = daysBetweenIso(today, m.expiry_date);
      if (daysExp < 21) return false; // Strict safety rule
      const protectedFloor = m.minimum_safety_stock + Math.ceil(m.daily_avg_consumption * 7);
      return m.available_quantity - protectedFloor >= 10;
    });

    for (const receiver of receivers) {
      const recFac = facMap.get(receiver.facility_id);
      if (!recFac) continue;

      const receiverDaysRem =
        receiver.daily_avg_consumption > 0
          ? Number((receiver.available_quantity / receiver.daily_avg_consumption).toFixed(1))
          : 999;

      // Target: bring receiver up to safety_stock + 10-day operational need
      const desiredQty = Math.max(
        10,
        Math.ceil(receiver.minimum_safety_stock + receiver.daily_avg_consumption * 10 - receiver.available_quantity)
      );

      for (const donor of donors) {
        if (donor.facility_id === receiver.facility_id) continue;
        const donorFac = facMap.get(donor.facility_id);
        if (!donorFac) continue;

        // Cold chain safety check
        const needsColdChain = donor.storage_temp.toLowerCase().includes('cold');
        const coldChainOk = !needsColdChain || Boolean(recFac.cold_chain_capable);
        if (!coldChainOk) continue;

        const donorExpDays = daysBetweenIso(today, donor.expiry_date);
        const protectedFloor = donor.minimum_safety_stock + Math.ceil(donor.daily_avg_consumption * 7);
        const maxTransferable = Math.floor(donor.available_quantity - protectedFloor);
        if (maxTransferable < 10) continue;

        const recommendedQty = Math.min(desiredQty, maxTransferable);
        const transportHours = estimateTransportHours(donorFac.transport_zone, recFac.transport_zone);
        const donorRemainingAfter = donor.available_quantity - recommendedQty;

        const priority: 'Critical' | 'High' | 'Moderate' =
          receiverDaysRem <= 5 ? 'Critical' : receiverDaysRem <= 9 ? 'High' : 'Moderate';

        recommendations.push({
          recommendation_id: `REC-${donor.id}-${receiver.id}`,
          medicine_name: medName,
          category: receiver.category,
          donor_medicine_id: donor.id,
          receiver_medicine_id: receiver.id,
          donor_facility_id: donor.facility_id,
          donor_facility_name: donor.facility_name,
          receiver_facility_id: receiver.facility_id,
          receiver_facility_name: receiver.facility_name,
          donor_available: donor.available_quantity,
          donor_safety_stock: donor.minimum_safety_stock,
          donor_remaining_after: donorRemainingAfter,
          receiver_available: receiver.available_quantity,
          receiver_safety_stock: receiver.minimum_safety_stock,
          receiver_days_remaining: receiverDaysRem,
          transferable_quantity: maxTransferable,
          recommended_quantity: recommendedQty,
          donor_expiry_date: donor.expiry_date,
          donor_days_until_expiry: donorExpDays,
          transport_hours: transportHours,
          cold_chain_verified: coldChainOk,
          priority,
          explanation: `${receiver.facility_name} holds ${receiver.available_quantity} units (~${receiverDaysRem} days left vs safety floor ${receiver.minimum_safety_stock}). ${donor.facility_name} holds ${donor.available_quantity} units (${donorExpDays}d shelf-life remaining) and retains ${donorRemainingAfter} units above its ${donor.minimum_safety_stock} safety stock. Cold-chain & transit (${transportHours}h) verified.`,
        });
      }
    }
  }

  const priorityRank = { Critical: 0, High: 1, Moderate: 2 };
  return recommendations.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);
}

export function computeProcurementRecommendations(): ProcurementRecommendation[] {
  const meds = db.prepare('SELECT * FROM medicines ORDER BY medicine_name ASC').all() as MedicineRow[];
  const pendingPoRows = db
    .prepare(
      "SELECT medicine_id, SUM(ordered_quantity) as total_pending FROM purchase_orders WHERE status IN ('Pending', 'In Transit') GROUP BY medicine_id"
    )
    .all() as Array<{ medicine_id: string; total_pending: number }>;

  const pendingMap = new Map(pendingPoRows.map((p) => [p.medicine_id, p.total_pending]));

  return meds
    .map((med) => {
      const forecast = computeForecastForMedicine(med);
      const pendingQty = pendingMap.get(med.id) ?? 0;
      const leadTimeDemand = Math.ceil(forecast.ml_predicted_daily_demand * med.lead_time_days);
      const demand30d = Math.ceil(forecast.ml_predicted_daily_demand * 30);

      // Target stock = 30-day demand + safety stock + lead time buffer
      const targetPosition = demand30d + med.minimum_safety_stock;
      const currentPlusPending = med.available_quantity + pendingQty;
      const rawDeficit = targetPosition - currentPlusPending;
      const recommendedQty = rawDeficit > 5 ? Math.ceil(rawDeficit / 5) * 5 : 0;
      const estimatedCost = Number((recommendedQty * med.unit_cost).toFixed(2));

      let urgency: ProcurementRecommendation['urgency'] = 'Sufficient';
      if (forecast.ml_days_remaining <= med.lead_time_days + 2 && pendingQty === 0) {
        urgency = 'Immediate';
      } else if (recommendedQty > 0 && forecast.ml_days_remaining <= 16) {
        urgency = 'Upcoming';
      } else if (recommendedQty > 0) {
        urgency = 'Routine';
      }

      const rationale =
        recommendedQty > 0
          ? `30d ML demand (${demand30d}) + safety (${med.minimum_safety_stock}) minus current (${med.available_quantity}) & pending POs (${pendingQty}) yields ${recommendedQty} units across ${med.lead_time_days}d supplier lead time.`
          : `Stock (${med.available_quantity}) + pending POs (${pendingQty}) sufficiently covers 30d demand (${demand30d}) and safety stock.`;

      return {
        medicine_id: med.id,
        medicine_name: med.medicine_name,
        category: med.category,
        facility_id: med.facility_id,
        facility_name: med.facility_name,
        supplier: med.supplier,
        lead_time_days: med.lead_time_days,
        available_quantity: med.available_quantity,
        minimum_safety_stock: med.minimum_safety_stock,
        ml_predicted_daily_demand: forecast.ml_predicted_daily_demand,
        expected_lead_time_demand: leadTimeDemand,
        expected_30d_demand: demand30d,
        pending_po_quantity: pendingQty,
        recommended_order_quantity: recommendedQty,
        estimated_order_cost: estimatedCost,
        urgency,
        rationale,
      };
    })
    .sort((a, b) => {
      const rank = { Immediate: 0, Upcoming: 1, Routine: 2, Sufficient: 3 };
      return rank[a.urgency] - rank[b.urgency];
    });
}

export function getDashboardSummary(): DashboardSummary {
  const facilities = db.prepare('SELECT * FROM facilities').all() as FacilityRow[];
  const medsRaw = db.prepare('SELECT * FROM medicines').all() as MedicineRow[];
  const meds = medsRaw.map(enrichMedicineRow);
  const expiryItems = getExpiryIntelligence();

  const pendingRedist = db
    .prepare("SELECT COUNT(*) as c FROM redistribution_requests WHERE status = 'Pending'")
    .get() as { c: number };

  const recentActivities = db
    .prepare('SELECT * FROM activity_logs ORDER BY id DESC LIMIT 10')
    .all() as ActivityLog[];

  const criticalRisks = meds.filter((m) => m.status === 'Critical').length;
  const nearExpiry = expiryItems.filter(
    (e) => e.expiry_bucket === 'Within 30 Days' || e.expiry_bucket === 'Within 60 Days' || e.expiry_bucket === 'Expired'
  ).length;
  const surplusUnits = meds
    .filter((m) => m.status === 'Surplus')
    .reduce((sum, m) => sum + Math.max(0, m.available_quantity - m.minimum_safety_stock), 0);

  const totalInventoryValue = Number(
    meds.reduce((sum, m) => sum + m.available_quantity * m.unit_cost, 0).toFixed(2)
  );
  const potentialWastageValue = Number(
    expiryItems.reduce((sum, e) => sum + e.potential_wastage_value, 0).toFixed(2)
  );

  // Demand trend across all facilities by month (from consumption_history)
  const monthlyRows = db
    .prepare(
      `SELECT substr(date, 1, 7) as month, ROUND(AVG(units_consumed) * 30 * COUNT(DISTINCT medicine_id)) as total_consumed
       FROM consumption_history
       GROUP BY substr(date, 1, 7)
       ORDER BY month ASC`
    )
    .all() as Array<{ month: string; total_consumed: number }>;

  const demandTrend: DashboardSummary['demand_trend'] = monthlyRows.map((r) => ({
    month: r.month,
    total_consumed: Math.round(r.total_consumed),
    forecasted: null,
  }));

  if (demandTrend.length >= 2) {
    const last = demandTrend[demandTrend.length - 1];
    const prev = demandTrend[demandTrend.length - 2];
    const delta = (last.total_consumed - prev.total_consumed) * 0.65;
    demandTrend[demandTrend.length - 1].forecasted = last.total_consumed;
    const baseMonth = todayIso().slice(0, 7);
    demandTrend.push({
      month: addDaysIso(baseMonth + '-01', 32).slice(0, 7) + ' (ML)',
      total_consumed: Math.round(last.total_consumed + delta),
      forecasted: Math.round(last.total_consumed + delta),
    });
    demandTrend.push({
      month: addDaysIso(baseMonth + '-01', 63).slice(0, 7) + ' (ML)',
      total_consumed: Math.round(last.total_consumed + delta * 1.9),
      forecasted: Math.round(last.total_consumed + delta * 1.9),
    });
  }

  // Category stockout distribution
  const catMap = new Map<
    string,
    { critical: number; warning: number; normal: number; surplus: number }
  >();
  for (const m of meds) {
    const entry = catMap.get(m.category) ?? { critical: 0, warning: 0, normal: 0, surplus: 0 };
    if (m.status === 'Critical') entry.critical += 1;
    else if (m.status === 'Warning') entry.warning += 1;
    else if (m.status === 'Surplus') entry.surplus += 1;
    else entry.normal += 1;
    catMap.set(m.category, entry);
  }
  const stockoutDistribution = Array.from(catMap.entries()).map(([category, counts]) => ({
    category,
    ...counts,
  }));

  // Expiry buckets
  const expiryBuckets = {
    expired: expiryItems.filter((e) => e.expiry_bucket === 'Expired').length,
    within_30: expiryItems.filter((e) => e.expiry_bucket === 'Within 30 Days').length,
    within_60: expiryItems.filter((e) => e.expiry_bucket === 'Within 60 Days').length,
    within_90: expiryItems.filter((e) => e.expiry_bucket === 'Within 90 Days').length,
    safe: expiryItems.filter((e) => e.expiry_bucket === 'Safe (>90 Days)').length,
  };

  // Facility comparison
  const facilityComparison = facilities.map((fac) => {
    const facMeds = meds.filter((m) => m.facility_id === fac.id);
    const facExp = expiryItems.filter(
      (e) =>
        e.facility_id === fac.id &&
        (e.expiry_bucket === 'Expired' ||
          e.expiry_bucket === 'Within 30 Days' ||
          e.expiry_bucket === 'Within 60 Days')
    );
    return {
      facility_id: fac.id,
      facility_name: fac.name,
      total_units: facMeds.reduce((s, m) => s + m.available_quantity, 0),
      critical_count: facMeds.filter((m) => m.status === 'Critical').length,
      near_expiry_count: facExp.length,
      surplus_units: facMeds
        .filter((m) => m.status === 'Surplus')
        .reduce((s, m) => s + Math.max(0, m.available_quantity - m.minimum_safety_stock), 0),
    };
  });

  return {
    kpis: {
      total_facilities: facilities.length,
      total_medicines_tracked: meds.length,
      critical_stockout_risks: criticalRisks,
      medicines_near_expiry: nearExpiry,
      available_surplus_units: surplusUnits,
      pending_redistribution_requests: pendingRedist.c,
      total_inventory_value: totalInventoryValue,
      potential_wastage_value: potentialWastageValue,
    },
    demand_trend: demandTrend,
    stockout_distribution: stockoutDistribution,
    expiry_buckets: expiryBuckets,
    facility_comparison: facilityComparison,
    recent_activities: recentActivities,
  };
}
