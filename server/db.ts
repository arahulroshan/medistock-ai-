import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { hashPassword } from './auth.ts';

function resolveWritableDbPath(): string {
  const localPath = path.resolve(process.cwd(), 'medistock.db');
  try {
    fs.accessSync(process.cwd(), fs.constants.W_OK);
    return localPath;
  } catch {
    return path.join(os.tmpdir(), 'medistock.db');
  }
}

const DB_PATH = resolveWritableDbPath();
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

function isoDateDaysFromNow(daysOffset: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

function isoTimestampNow(): string {
  return new Date().toISOString();
}

export function initializeDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS facilities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      type TEXT NOT NULL,
      bed_capacity INTEGER NOT NULL,
      cold_chain_capable INTEGER NOT NULL DEFAULT 1,
      transport_zone TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('Administrator', 'Hospital Manager', 'Inventory Officer')),
      facility_id TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE SET NULL
    );

    CREATE TABLE IF NOT EXISTS medicines (
      id TEXT PRIMARY KEY,
      medicine_name TEXT NOT NULL,
      category TEXT NOT NULL,
      batch_number TEXT NOT NULL,
      facility_id TEXT NOT NULL,
      facility_name TEXT NOT NULL,
      available_quantity INTEGER NOT NULL,
      minimum_safety_stock INTEGER NOT NULL,
      daily_avg_consumption REAL NOT NULL,
      expiry_date TEXT NOT NULL,
      supplier TEXT NOT NULL,
      lead_time_days INTEGER NOT NULL,
      unit_cost REAL NOT NULL DEFAULT 18.5,
      storage_temp TEXT NOT NULL DEFAULT 'Ambient 15-25°C',
      updated_at TEXT NOT NULL,
      FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS consumption_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      medicine_id TEXT NOT NULL,
      facility_id TEXT NOT NULL,
      medicine_name TEXT NOT NULL,
      date TEXT NOT NULL,
      units_consumed REAL NOT NULL,
      FOREIGN KEY (medicine_id) REFERENCES medicines(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_consumption_med_date
      ON consumption_history(medicine_id, date);

    CREATE TABLE IF NOT EXISTS redistribution_requests (
      id TEXT PRIMARY KEY,
      medicine_name TEXT NOT NULL,
      donor_medicine_id TEXT NOT NULL,
      receiver_medicine_id TEXT NOT NULL,
      donor_facility_id TEXT NOT NULL,
      donor_facility_name TEXT NOT NULL,
      receiver_facility_id TEXT NOT NULL,
      receiver_facility_name TEXT NOT NULL,
      quantity INTEGER NOT NULL,
      donor_remaining_after INTEGER NOT NULL,
      donor_safety_stock INTEGER NOT NULL,
      transport_hours REAL NOT NULL,
      cold_chain_verified INTEGER NOT NULL DEFAULT 1,
      expiry_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Completed')),
      rationale TEXT NOT NULL,
      requested_by TEXT NOT NULL,
      approved_by TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS purchase_orders (
      id TEXT PRIMARY KEY,
      medicine_id TEXT NOT NULL,
      medicine_name TEXT NOT NULL,
      facility_id TEXT NOT NULL,
      facility_name TEXT NOT NULL,
      supplier TEXT NOT NULL,
      ordered_quantity INTEGER NOT NULL,
      estimated_cost REAL NOT NULL,
      lead_time_days INTEGER NOT NULL,
      expected_delivery_date TEXT NOT NULL,
      status TEXT NOT NULL CHECK (status IN ('Pending', 'In Transit', 'Delivered', 'Cancelled')),
      created_by TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_name TEXT NOT NULL,
      actor_role TEXT NOT NULL,
      action_type TEXT NOT NULL,
      summary TEXT NOT NULL,
      severity TEXT NOT NULL CHECK (severity IN ('info', 'warning', 'critical', 'success')),
      created_at TEXT NOT NULL
    );
  `);

  const facilityCountRow = db.prepare('SELECT COUNT(*) as count FROM facilities').get() as { count: number };
  if (facilityCountRow.count > 0) {
    return;
  }

  const now = isoTimestampNow();

  const insertFacility = db.prepare(`
    INSERT INTO facilities (id, name, city, type, bed_capacity, cold_chain_capable, transport_zone, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const facilities = [
    ['FAC-01', 'Metro General Medical Center', 'Chicago Central', 'Tertiary Care', 620, 1, 'Zone A', now],
    ['FAC-02', 'Apex Trauma & Surgical Institute', 'Chicago West', 'Trauma Center', 410, 1, 'Zone A', now],
    ['FAC-03', 'Verdant Valley Community Hospital', 'Evanston', 'Community Hospital', 240, 1, 'Zone B', now],
    ['FAC-04', 'Harborview Oncology & Cardiac Center', 'Oak Park', 'Specialty Institute', 310, 1, 'Zone B', now],
    ['FAC-05', 'Northgate Regional Clinic', 'Skokie', 'Regional Clinic', 120, 0, 'Zone C', now],
  ] as const;

  const insertUser = db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, facility_id, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertMedicine = db.prepare(`
    INSERT INTO medicines (
      id, medicine_name, category, batch_number, facility_id, facility_name,
      available_quantity, minimum_safety_stock, daily_avg_consumption,
      expiry_date, supplier, lead_time_days, unit_cost, storage_temp, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertHistory = db.prepare(`
    INSERT INTO consumption_history (medicine_id, facility_id, medicine_name, date, units_consumed)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertRedistribution = db.prepare(`
    INSERT INTO redistribution_requests (
      id, medicine_name, donor_medicine_id, receiver_medicine_id,
      donor_facility_id, donor_facility_name, receiver_facility_id, receiver_facility_name,
      quantity, donor_remaining_after, donor_safety_stock, transport_hours,
      cold_chain_verified, expiry_date, status, rationale, requested_by, approved_by,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertPo = db.prepare(`
    INSERT INTO purchase_orders (
      id, medicine_id, medicine_name, facility_id, facility_name, supplier,
      ordered_quantity, estimated_cost, lead_time_days, expected_delivery_date,
      status, created_by, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertActivity = db.prepare(`
    INSERT INTO activity_logs (actor_name, actor_role, action_type, summary, severity, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  // Seed 34 realistic medicine batches across 5 facilities
  interface SeedMed {
    id: string;
    name: string;
    cat: string;
    batch: string;
    facId: string;
    facName: string;
    qty: number;
    safety: number;
    daily: number;
    expDays: number;
    supplier: string;
    lead: number;
    cost: number;
    temp: string;
    trendSlope: number; // positive = rising demand, negative = falling
  }

  const seedMeds: SeedMed[] = [
    // Hero Demo Scenario: Meropenem 1g IV (Critical at FAC-01, Surplus at FAC-02, Normal at FAC-03)
    { id: 'MED-101', name: 'Meropenem 1g IV', cat: 'Antibiotics', batch: 'BCH-MR-8841', facId: 'FAC-01', facName: 'Metro General Medical Center', qty: 14, safety: 45, daily: 4.5, expDays: 195, supplier: 'AstraMed Pharma', lead: 6, cost: 34.0, temp: 'Ambient 15-25°C', trendSlope: 0.014 },
    { id: 'MED-102', name: 'Meropenem 1g IV', cat: 'Antibiotics', batch: 'BCH-MR-9104', facId: 'FAC-02', facName: 'Apex Trauma & Surgical Institute', qty: 165, safety: 40, daily: 3.8, expDays: 240, supplier: 'AstraMed Pharma', lead: 6, cost: 34.0, temp: 'Ambient 15-25°C', trendSlope: 0.002 },
    { id: 'MED-103', name: 'Meropenem 1g IV', cat: 'Antibiotics', batch: 'BCH-MR-7720', facId: 'FAC-03', facName: 'Verdant Valley Community Hospital', qty: 54, safety: 25, daily: 2.1, expDays: 160, supplier: 'AstraMed Pharma', lead: 6, cost: 34.0, temp: 'Ambient 15-25°C', trendSlope: 0.001 },

    // Scenario 2: Norepinephrine Bitartrate 4mg (Critical at FAC-04, Surplus at FAC-01)
    { id: 'MED-104', name: 'Norepinephrine Bitartrate 4mg', cat: 'Critical Care', batch: 'BCH-NE-3012', facId: 'FAC-04', facName: 'Harborview Oncology & Cardiac Center', qty: 12, safety: 35, daily: 3.4, expDays: 150, supplier: 'Vanguard BioSupply', lead: 5, cost: 42.5, temp: 'Ambient 15-25°C', trendSlope: 0.011 },
    { id: 'MED-105', name: 'Norepinephrine Bitartrate 4mg', cat: 'Critical Care', batch: 'BCH-NE-3390', facId: 'FAC-01', facName: 'Metro General Medical Center', qty: 142, safety: 36, daily: 3.1, expDays: 280, supplier: 'Vanguard BioSupply', lead: 5, cost: 42.5, temp: 'Ambient 15-25°C', trendSlope: -0.001 },

    // Scenario 3: Insulin Glargine 100U/mL Cold Chain (Critical at FAC-03, Surplus at FAC-02, also FAC-05 lacks cold chain!)
    { id: 'MED-106', name: 'Insulin Glargine 100U/mL', cat: 'Insulin & Endocrine', batch: 'BCH-IG-5521', facId: 'FAC-03', facName: 'Verdant Valley Community Hospital', qty: 18, safety: 40, daily: 4.2, expDays: 140, supplier: 'Nordic BioPharma', lead: 7, cost: 58.0, temp: 'Cold Chain 2-8°C', trendSlope: 0.009 },
    { id: 'MED-107', name: 'Insulin Glargine 100U/mL', cat: 'Insulin & Endocrine', batch: 'BCH-IG-5980', facId: 'FAC-02', facName: 'Apex Trauma & Surgical Institute', qty: 170, safety: 35, daily: 3.2, expDays: 220, supplier: 'Nordic BioPharma', lead: 7, cost: 58.0, temp: 'Cold Chain 2-8°C', trendSlope: 0.001 },

    // Expiry within 30 days
    { id: 'MED-108', name: 'Epinephrine 1mg/mL Auto-Injector', cat: 'Critical Care', batch: 'BCH-EP-1102', facId: 'FAC-01', facName: 'Metro General Medical Center', qty: 92, safety: 30, daily: 2.0, expDays: 22, supplier: 'ApexRx Clinical', lead: 4, cost: 65.0, temp: 'Ambient 15-25°C', trendSlope: 0.002 },
    { id: 'MED-109', name: 'Ceftriaxone 1g IV', cat: 'Antibiotics', batch: 'BCH-CF-4022', facId: 'FAC-05', facName: 'Northgate Regional Clinic', qty: 110, safety: 28, daily: 2.3, expDays: 27, supplier: 'MedCore Generics', lead: 5, cost: 14.5, temp: 'Ambient 15-25°C', trendSlope: -0.002 },
    { id: 'MED-110', name: 'Vancomycin HCl 1g', cat: 'Antibiotics', batch: 'BCH-VN-2190', facId: 'FAC-02', facName: 'Apex Trauma & Surgical Institute', qty: 78, safety: 30, daily: 2.1, expDays: 19, supplier: 'AstraMed Pharma', lead: 6, cost: 26.0, temp: 'Ambient 15-25°C', trendSlope: 0.001 },

    // Expiry within 60 days
    { id: 'MED-111', name: 'Propofol 10mg/mL Emulsion', cat: 'Critical Care', batch: 'BCH-PR-6109', facId: 'FAC-02', facName: 'Apex Trauma & Surgical Institute', qty: 145, safety: 45, daily: 3.1, expDays: 44, supplier: 'Vanguard BioSupply', lead: 4, cost: 31.0, temp: 'Ambient 15-25°C', trendSlope: 0.003 },
    { id: 'MED-112', name: 'Heparin Sodium 5000U/mL', cat: 'Cardiovascular', batch: 'BCH-HP-7822', facId: 'FAC-04', facName: 'Harborview Oncology & Cardiac Center', qty: 130, safety: 40, daily: 2.8, expDays: 52, supplier: 'CardioLife Labs', lead: 5, cost: 19.0, temp: 'Ambient 15-25°C', trendSlope: 0.002 },
    { id: 'MED-113', name: 'Ondansetron 4mg/2mL', cat: 'Oncology', batch: 'BCH-ON-3310', facId: 'FAC-04', facName: 'Harborview Oncology & Cardiac Center', qty: 96, safety: 35, daily: 2.4, expDays: 58, supplier: 'OncologyDirect', lead: 6, cost: 16.0, temp: 'Ambient 15-25°C', trendSlope: 0.004 },

    // Expiry within 90 days
    { id: 'MED-114', name: 'Piperacillin-Tazobactam 4.5g', cat: 'Antibiotics', batch: 'BCH-PT-9012', facId: 'FAC-01', facName: 'Metro General Medical Center', qty: 118, safety: 50, daily: 4.1, expDays: 76, supplier: 'AstraMed Pharma', lead: 6, cost: 28.0, temp: 'Ambient 15-25°C', trendSlope: 0.003 },
    { id: 'MED-115', name: 'Amiodarone HCl 150mg IV', cat: 'Cardiovascular', batch: 'BCH-AM-4481', facId: 'FAC-04', facName: 'Harborview Oncology & Cardiac Center', qty: 68, safety: 25, daily: 1.5, expDays: 84, supplier: 'CardioLife Labs', lead: 5, cost: 24.0, temp: 'Ambient 15-25°C', trendSlope: 0.001 },
    { id: 'MED-116', name: 'Furosemide 40mg/4mL IV', cat: 'Cardiovascular', batch: 'BCH-FR-1208', facId: 'FAC-03', facName: 'Verdant Valley Community Hospital', qty: 84, safety: 30, daily: 2.2, expDays: 88, supplier: 'MedCore Generics', lead: 4, cost: 11.5, temp: 'Ambient 15-25°C', trendSlope: 0.002 },

    // Expired Batch (Quarantined - must NEVER be recommended for transfer!)
    { id: 'MED-117', name: 'Azithromycin 500mg IV', cat: 'Antibiotics', batch: 'BCH-AZ-0041', facId: 'FAC-05', facName: 'Northgate Regional Clinic', qty: 16, safety: 15, daily: 0.8, expDays: -6, supplier: 'MedCore Generics', lead: 5, cost: 18.0, temp: 'Ambient 15-25°C', trendSlope: 0.0 },

    // Additional critical / warning items for procurement & forecasting richness
    { id: 'MED-118', name: 'Vancomycin HCl 1g', cat: 'Antibiotics', batch: 'BCH-VN-2499', facId: 'FAC-05', facName: 'Northgate Regional Clinic', qty: 11, safety: 22, daily: 1.9, expDays: 190, supplier: 'AstraMed Pharma', lead: 6, cost: 26.0, temp: 'Ambient 15-25°C', trendSlope: 0.008 },
    { id: 'MED-119', name: 'Heparin Sodium 5000U/mL', cat: 'Cardiovascular', batch: 'BCH-HP-7910', facId: 'FAC-01', facName: 'Metro General Medical Center', qty: 32, safety: 55, daily: 4.8, expDays: 210, supplier: 'CardioLife Labs', lead: 5, cost: 19.0, temp: 'Ambient 15-25°C', trendSlope: 0.012 },
    { id: 'MED-120', name: 'Albuterol Sulfate HFA Inhaler', cat: 'Emergency & IV Fluids', batch: 'BCH-AL-5100', facId: 'FAC-05', facName: 'Northgate Regional Clinic', qty: 19, safety: 30, daily: 2.4, expDays: 260, supplier: 'RespiraCare Inc', lead: 5, cost: 32.0, temp: 'Ambient 15-25°C', trendSlope: 0.006 },
    { id: 'MED-121', name: 'Albuterol Sulfate HFA Inhaler', cat: 'Emergency & IV Fluids', batch: 'BCH-AL-5342', facId: 'FAC-03', facName: 'Verdant Valley Community Hospital', qty: 125, safety: 30, daily: 2.2, expDays: 310, supplier: 'RespiraCare Inc', lead: 5, cost: 32.0, temp: 'Ambient 15-25°C', trendSlope: 0.001 },

    // Normal & Surplus inventory across facilities (34 total)
    { id: 'MED-122', name: 'Atorvastatin Calcium 40mg', cat: 'Cardiovascular', batch: 'BCH-AT-8011', facId: 'FAC-01', facName: 'Metro General Medical Center', qty: 240, safety: 80, daily: 5.5, expDays: 340, supplier: 'CardioLife Labs', lead: 4, cost: 6.5, temp: 'Ambient 15-25°C', trendSlope: 0.004 },
    { id: 'MED-123', name: 'Metoprolol Tartrate 50mg', cat: 'Cardiovascular', batch: 'BCH-MT-6612', facId: 'FAC-04', facName: 'Harborview Oncology & Cardiac Center', qty: 210, safety: 70, daily: 4.9, expDays: 295, supplier: 'CardioLife Labs', lead: 4, cost: 7.2, temp: 'Ambient 15-25°C', trendSlope: 0.003 },
    { id: 'MED-124', name: 'Pantoprazole Sodium 40mg IV', cat: 'Emergency & IV Fluids', batch: 'BCH-PN-4920', facId: 'FAC-01', facName: 'Metro General Medical Center', qty: 155, safety: 60, daily: 4.4, expDays: 245, supplier: 'MedCore Generics', lead: 4, cost: 13.0, temp: 'Ambient 15-25°C', trendSlope: 0.002 },
    { id: 'MED-125', name: 'Morphine Sulfate 10mg/mL', cat: 'Analgesics', batch: 'BCH-MS-3180', facId: 'FAC-02', facName: 'Apex Trauma & Surgical Institute', qty: 88, safety: 40, daily: 3.1, expDays: 270, supplier: 'ApexRx Clinical', lead: 7, cost: 29.0, temp: 'Ambient 15-25°C', trendSlope: 0.003 },
    { id: 'MED-126', name: 'Linezolid 600mg/300mL IV', cat: 'Antibiotics', batch: 'BCH-LN-7402', facId: 'FAC-04', facName: 'Harborview Oncology & Cardiac Center', qty: 42, safety: 25, daily: 1.8, expDays: 185, supplier: 'AstraMed Pharma', lead: 6, cost: 74.0, temp: 'Ambient 15-25°C', trendSlope: 0.002 },
    { id: 'MED-127', name: 'Sodium Chloride 0.9% 1000mL', cat: 'Emergency & IV Fluids', batch: 'BCH-NS-9910', facId: 'FAC-01', facName: 'Metro General Medical Center', qty: 480, safety: 180, daily: 14.5, expDays: 390, supplier: 'MedCore Generics', lead: 3, cost: 4.8, temp: 'Ambient 15-25°C', trendSlope: 0.015 },
    { id: 'MED-128', name: 'Sodium Chloride 0.9% 1000mL', cat: 'Emergency & IV Fluids', batch: 'BCH-NS-9945', facId: 'FAC-02', facName: 'Apex Trauma & Surgical Institute', qty: 390, safety: 150, daily: 12.2, expDays: 365, supplier: 'MedCore Generics', lead: 3, cost: 4.8, temp: 'Ambient 15-25°C', trendSlope: 0.011 },
    { id: 'MED-129', name: 'Lactated Ringers 1000mL IV', cat: 'Emergency & IV Fluids', batch: 'BCH-LR-8120', facId: 'FAC-03', facName: 'Verdant Valley Community Hospital', qty: 210, safety: 90, daily: 7.5, expDays: 310, supplier: 'MedCore Generics', lead: 3, cost: 5.2, temp: 'Ambient 15-25°C', trendSlope: 0.005 },
    { id: 'MED-130', name: 'Enoxaparin Sodium 40mg/0.4mL', cat: 'Cardiovascular', batch: 'BCH-EX-4421', facId: 'FAC-02', facName: 'Apex Trauma & Surgical Institute', qty: 134, safety: 50, daily: 4.0, expDays: 225, supplier: 'Vanguard BioSupply', lead: 5, cost: 22.0, temp: 'Ambient 15-25°C', trendSlope: 0.004 },
    { id: 'MED-131', name: 'Paclitaxel 100mg/16.7mL', cat: 'Oncology', batch: 'BCH-PX-1884', facId: 'FAC-04', facName: 'Harborview Oncology & Cardiac Center', qty: 28, safety: 15, daily: 1.1, expDays: 175, supplier: 'OncologyDirect', lead: 8, cost: 145.0, temp: 'Cold Chain 2-8°C', trendSlope: 0.002 },
    { id: 'MED-132', name: 'Remdesivir 100mg Lyophilized', cat: 'Vaccines & Biologics', batch: 'BCH-RM-5018', facId: 'FAC-01', facName: 'Metro General Medical Center', qty: 62, safety: 25, daily: 1.8, expDays: 215, supplier: 'Nordic BioPharma', lead: 7, cost: 120.0, temp: 'Cold Chain 2-8°C', trendSlope: -0.001 },
    { id: 'MED-133', name: 'Pneumococcal Conjugate PCV20', cat: 'Vaccines & Biologics', batch: 'BCH-PC-6201', facId: 'FAC-03', facName: 'Verdant Valley Community Hospital', qty: 95, safety: 30, daily: 2.2, expDays: 250, supplier: 'Nordic BioPharma', lead: 7, cost: 88.0, temp: 'Cold Chain 2-8°C', trendSlope: 0.003 },
    { id: 'MED-134', name: 'Ketorolac Tromethamine 30mg/mL', cat: 'Analgesics', batch: 'BCH-KT-3720', facId: 'FAC-05', facName: 'Northgate Regional Clinic', qty: 72, safety: 25, daily: 2.0, expDays: 195, supplier: 'ApexRx Clinical', lead: 4, cost: 9.5, temp: 'Ambient 15-25°C', trendSlope: 0.001 },
  ];

  const seedTx = db.transaction(() => {
    for (const f of facilities) {
      insertFacility.run(...f);
    }

    // Pre-hash demo credentials for the 3 roles
    insertUser.run(
      'USR-01',
      'Dr. Elena Vance',
      'admin@medistock.ai',
      hashPassword('MediAdmin!2026'),
      'Administrator',
      null,
      now
    );
    insertUser.run(
      'USR-02',
      'Marcus Thorne',
      'manager@medistock.ai',
      hashPassword('MediManager!2026'),
      'Hospital Manager',
      'FAC-01',
      now
    );
    insertUser.run(
      'USR-03',
      'Priya Nair',
      'officer@medistock.ai',
      hashPassword('MediOfficer!2026'),
      'Inventory Officer',
      'FAC-02',
      now
    );

    // Insert 34 medicine batches & 270 days (9 months) of historical consumption per batch
    for (let idx = 0; idx < seedMeds.length; idx++) {
      const m = seedMeds[idx];
      insertMedicine.run(
        m.id,
        m.name,
        m.cat,
        m.batch,
        m.facId,
        m.facName,
        m.qty,
        m.safety,
        m.daily,
        isoDateDaysFromNow(m.expDays),
        m.supplier,
        m.lead,
        m.cost,
        m.temp,
        now
      );

      // Generate 270 days (9 months) of deterministic realistic daily consumption
      // Sampling every 3 days (90 points per medicine = 3,060 rows) gives fast queries + exact 9-month span!
      for (let dayOffset = -270; dayOffset <= -1; dayOffset += 3) {
        const progress = (dayOffset + 270) / 270; // 0 -> 1
        const seasonalWave = Math.sin(((dayOffset + idx * 17) / 45) * Math.PI) * 0.14;
        const deterministicNoise = Math.cos((dayOffset * 13 + idx * 7) * 0.7) * 0.11;
        const trendMultiplier = 1 + (m.trendSlope * 30) * (progress - 0.5) * 2;
        const rawDaily = m.daily * trendMultiplier * (1 + seasonalWave + deterministicNoise);
        const clamped = Math.max(0.2, Number(rawDaily.toFixed(2)));
        insertHistory.run(m.id, m.facId, m.name, isoDateDaysFromNow(dayOffset), clamped);
      }
    }

    // Seed initial redistribution request demonstrating pending human approval
    insertRedistribution.run(
      'RED-2026-01',
      'Meropenem 1g IV',
      'MED-102',
      'MED-101',
      'FAC-02',
      'Apex Trauma & Surgical Institute',
      'FAC-01',
      'Metro General Medical Center',
      60,
      105,
      40,
      1.5,
      1,
      isoDateDaysFromNow(240),
      'Pending',
      'Metro General Medical Center has 14 units of Meropenem 1g IV (~3.1 days remaining). Apex Trauma & Surgical Institute holds 165 units (surplus above safety stock of 40 + 7-day buffer). Transferring 60 units prevents critical ICU shortage within 1.5h transit.',
      'MediStock Redistribution Engine',
      null,
      now,
      now
    );

    // Seed 2 pending Purchase Orders
    insertPo.run(
      'PO-2026-01',
      'MED-119',
      'Heparin Sodium 5000U/mL',
      'FAC-01',
      'Metro General Medical Center',
      'CardioLife Labs',
      120,
      2280.0,
      5,
      isoDateDaysFromNow(4),
      'In Transit',
      'Marcus Thorne',
      now
    );

    insertPo.run(
      'PO-2026-02',
      'MED-118',
      'Vancomycin HCl 1g',
      'FAC-05',
      'Northgate Regional Clinic',
      'AstraMed Pharma',
      60,
      1560.0,
      6,
      isoDateDaysFromNow(6),
      'Pending',
      'Dr. Elena Vance',
      now
    );

    // Seed initial activity logs
    insertActivity.run(
      'AI Forecasting Engine',
      'System',
      'AI_ANALYSIS',
      'Critical stockout alert: Meropenem 1g IV at Metro General Medical Center projected to deplete in 3.1 days.',
      'critical',
      now
    );
    insertActivity.run(
      'MediStock Redistribution Engine',
      'System',
      'REDISTRIBUTION',
      'Generated transfer proposal RED-2026-01: 60 units of Meropenem 1g IV from Apex Trauma to Metro General.',
      'warning',
      now
    );
    insertActivity.run(
      'Marcus Thorne',
      'Hospital Manager',
      'PROCUREMENT',
      'Dispatched Purchase Order PO-2026-01 for 120 units of Heparin Sodium 5000U/mL (In Transit).',
      'info',
      now
    );
    insertActivity.run(
      'Expiry Guard',
      'System',
      'INVENTORY',
      'Quarantined expired batch BCH-AZ-0041 (Azithromycin 500mg IV) at Northgate Regional Clinic; blocked from transfers.',
      'warning',
      now
    );
  });

  seedTx();
}
