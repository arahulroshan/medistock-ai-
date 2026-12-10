export type UserRole = 'Administrator' | 'Hospital Manager' | 'Inventory Officer';

export type StockStatus = 'Critical' | 'Warning' | 'Normal' | 'Surplus';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  facility_id: string | null;
  facility_name: string | null;
  created_at: string;
}

export interface Facility {
  id: string;
  name: string;
  city: string;
  type: string;
  bed_capacity: number;
  cold_chain_capable: boolean;
  transport_zone: string;
  created_at: string;
}

export interface MedicineBatch {
  id: string;
  medicine_name: string;
  category: string;
  batch_number: string;
  facility_id: string;
  facility_name: string;
  available_quantity: number;
  minimum_safety_stock: number;
  daily_avg_consumption: number;
  expiry_date: string;
  supplier: string;
  lead_time_days: number;
  unit_cost: number;
  storage_temp: string;
  updated_at: string;
  // Computed live indicators
  days_of_stock_remaining: number;
  days_until_expiry: number;
  status: StockStatus;
}

export interface StockoutForecast {
  medicine_id: string;
  medicine_name: string;
  category: string;
  batch_number: string;
  facility_id: string;
  facility_name: string;
  available_quantity: number;
  minimum_safety_stock: number;
  lead_time_days: number;
  // Rule-based baseline estimate
  rule_based_daily_avg: number;
  rule_based_days_remaining: number;
  rule_based_reorder_point: number;
  rule_based_risk: StockStatus;
  // Actual statistical / regression ML prediction from historical series
  ml_predicted_daily_demand: number;
  ml_trend_slope: number;
  ml_r_squared: number;
  ml_demand_volatility: number;
  ml_days_remaining: number;
  ml_shortage_probability: number;
  ml_expected_stockout_date: string;
  ml_recommended_reorder_date: string;
  ml_risk_category: StockStatus;
  historical_monthly: Array<{ month: string; actual: number }>;
  forecast_next_30_days: Array<{ day: string; predicted: number; upper: number; lower: number }>;
}

export interface ExpiryIntelligenceItem {
  medicine_id: string;
  medicine_name: string;
  category: string;
  batch_number: string;
  facility_id: string;
  facility_name: string;
  available_quantity: number;
  daily_avg_consumption: number;
  expiry_date: string;
  days_until_expiry: number;
  expiry_bucket: 'Expired' | 'Within 30 Days' | 'Within 60 Days' | 'Within 90 Days' | 'Safe (>90 Days)';
  projected_consumable_before_expiry: number;
  potential_wastage_units: number;
  potential_wastage_value: number;
  transfer_eligible: boolean;
  recommended_action: string;
}

export interface RedistributionRecommendation {
  recommendation_id: string;
  medicine_name: string;
  category: string;
  donor_medicine_id: string;
  receiver_medicine_id: string;
  donor_facility_id: string;
  donor_facility_name: string;
  receiver_facility_id: string;
  receiver_facility_name: string;
  donor_available: number;
  donor_safety_stock: number;
  donor_remaining_after: number;
  receiver_available: number;
  receiver_safety_stock: number;
  receiver_days_remaining: number;
  transferable_quantity: number;
  recommended_quantity: number;
  donor_expiry_date: string;
  donor_days_until_expiry: number;
  transport_hours: number;
  cold_chain_verified: boolean;
  priority: 'Critical' | 'High' | 'Moderate';
  explanation: string;
}

export interface RedistributionRequest {
  id: string;
  medicine_name: string;
  donor_medicine_id: string;
  receiver_medicine_id: string;
  donor_facility_id: string;
  donor_facility_name: string;
  receiver_facility_id: string;
  receiver_facility_name: string;
  quantity: number;
  donor_remaining_after: number;
  donor_safety_stock: number;
  transport_hours: number;
  cold_chain_verified: boolean;
  expiry_date: string;
  status: 'Pending' | 'Approved' | 'Rejected' | 'Completed';
  rationale: string;
  requested_by: string;
  approved_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProcurementRecommendation {
  medicine_id: string;
  medicine_name: string;
  category: string;
  facility_id: string;
  facility_name: string;
  supplier: string;
  lead_time_days: number;
  available_quantity: number;
  minimum_safety_stock: number;
  ml_predicted_daily_demand: number;
  expected_lead_time_demand: number;
  expected_30d_demand: number;
  pending_po_quantity: number;
  recommended_order_quantity: number;
  estimated_order_cost: number;
  urgency: 'Immediate' | 'Upcoming' | 'Routine' | 'Sufficient';
  rationale: string;
}

export interface PurchaseOrder {
  id: string;
  medicine_id: string;
  medicine_name: string;
  facility_id: string;
  facility_name: string;
  supplier: string;
  ordered_quantity: number;
  estimated_cost: number;
  lead_time_days: number;
  expected_delivery_date: string;
  status: 'Pending' | 'In Transit' | 'Delivered' | 'Cancelled';
  created_by: string;
  created_at: string;
}

export interface ActivityLog {
  id: number;
  actor_name: string;
  actor_role: string;
  action_type: string;
  summary: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  created_at: string;
}

export interface DashboardSummary {
  kpis: {
    total_facilities: number;
    total_medicines_tracked: number;
    critical_stockout_risks: number;
    medicines_near_expiry: number;
    available_surplus_units: number;
    pending_redistribution_requests: number;
    total_inventory_value: number;
    potential_wastage_value: number;
  };
  demand_trend: Array<{ month: string; total_consumed: number; forecasted: number | null }>;
  stockout_distribution: Array<{ category: string; critical: number; warning: number; normal: number; surplus: number }>;
  expiry_buckets: {
    expired: number;
    within_30: number;
    within_60: number;
    within_90: number;
    safe: number;
  };
  facility_comparison: Array<{
    facility_id: string;
    facility_name: string;
    total_units: number;
    critical_count: number;
    near_expiry_count: number;
    surplus_units: number;
  }>;
  recent_activities: ActivityLog[];
}

export interface AiDecisionAnalysis {
  headline: string;
  priority_level: 'Critical' | 'High' | 'Moderate';
  summary: string;
  affected_facilities: string[];
  risk_explanations: string[];
  recommended_actions: Array<{
    action: string;
    target_facility: string;
    quantity: string;
    rationale: string;
  }>;
  expected_benefits: string;
  verification_note: string;
}
