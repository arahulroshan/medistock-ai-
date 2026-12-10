import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { GoogleGenAI, Type } from '@google/genai';
import { db, initializeDatabase } from './server/db.ts';
import {
  hashPassword,
  requireAuth,
  requireRoles,
  signAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import { getAllStockoutForecasts, type MedicineRow } from './server/ml.ts';
import {
  computeProcurementRecommendations,
  computeRedistributionRecommendations,
  enrichMedicineRow,
  getDashboardSummary,
  getExpiryIntelligence,
} from './server/engines.ts';
import type { UserRole } from './src/types.ts';

initializeDatabase();

const app = express();
app.use(express.json({ limit: '1mb' }));

function logActivity(
  actorName: string,
  actorRole: string,
  actionType: string,
  summary: string,
  severity: 'info' | 'warning' | 'critical' | 'success'
): void {
  db.prepare(
    `INSERT INTO activity_logs (actor_name, actor_role, action_type, summary, severity, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(actorName, actorRole, actionType, summary, severity, new Date().toISOString());
}

// ============================================================================
// AUTHENTICATION & USER MANAGEMENT
// ============================================================================

app.post('/api/auth/demo-session', (_req, res) => {
  const user = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.facility_id, f.name as facility_name, u.created_at
       FROM users u
       LEFT JOIN facilities f ON u.facility_id = f.id
       WHERE u.email = 'admin@medistock.ai'`
    )
    .get() as
    | {
        id: string;
        name: string;
        email: string;
        role: UserRole;
        facility_id: string | null;
        facility_name: string | null;
        created_at: string;
      }
    | undefined;

  if (!user) {
    res.status(404).json({ error: 'Demo administrator account unavailable.' });
    return;
  }

  const token = signAuthToken({
    userId: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    facilityId: user.facility_id,
  });

  res.json({ token, user });
});

app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!email || !password) {
    res.status(400).json({ error: 'Email and password are required.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT u.*, f.name as facility_name
       FROM users u
       LEFT JOIN facilities f ON u.facility_id = f.id
       WHERE LOWER(u.email) = ?`
    )
    .get(email) as
    | {
        id: string;
        name: string;
        email: string;
        password_hash: string;
        role: UserRole;
        facility_id: string | null;
        facility_name: string | null;
        created_at: string;
      }
    | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }

  const token = signAuthToken({
    userId: row.id,
    email: row.email,
    name: row.name,
    role: row.role,
    facilityId: row.facility_id,
  });

  logActivity(row.name, row.role, 'AUTH', `${row.name} (${row.role}) signed in.`, 'info');

  res.json({
    token,
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      facility_id: row.facility_id,
      facility_name: row.facility_name,
      created_at: row.created_at,
    },
  });
});

app.get('/api/facilities/public', (_req, res) => {
  const rows = db.prepare('SELECT id, name FROM facilities ORDER BY id ASC').all();
  res.json({ facilities: rows });
});

app.post('/api/auth/register', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const requestedRole = typeof req.body?.role === 'string' ? req.body.role : 'Inventory Officer';
  const facilityId =
    typeof req.body?.facility_id === 'string' && req.body.facility_id.trim() !== ''
      ? req.body.facility_id.trim()
      : null;

  if (!name || name.length < 2) {
    res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    return;
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address (e.g. name@hospital.org).' });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: 'Password must be at least 6 characters.' });
    return;
  }

  const validRoles: UserRole[] = ['Administrator', 'Hospital Manager', 'Inventory Officer'];
  const role: UserRole = validRoles.includes(requestedRole as UserRole)
    ? (requestedRole as UserRole)
    : 'Inventory Officer';

  const existing = db
    .prepare('SELECT id FROM users WHERE LOWER(email) = ?')
    .get(email) as { id: string } | undefined;

  if (existing) {
    res.status(409).json({
      error: 'An account with this email already exists. Please sign in or use a different email.',
    });
    return;
  }

  let resolvedFacilityId: string | null = null;
  let facilityName: string | null = null;
  if (facilityId && role !== 'Administrator') {
    const fac = db
      .prepare('SELECT id, name FROM facilities WHERE id = ?')
      .get(facilityId) as { id: string; name: string } | undefined;
    if (!fac) {
      res.status(400).json({ error: 'Selected healthcare facility was not found.' });
      return;
    }
    resolvedFacilityId = fac.id;
    facilityName = fac.name;
  }

  const id = `USR-${Date.now().toString(36).toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const passwordHash = hashPassword(password);

  db.prepare(
    `INSERT INTO users (id, name, email, password_hash, role, facility_id, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, name, email, passwordHash, role, resolvedFacilityId, createdAt);

  const token = signAuthToken({
    userId: id,
    email,
    name,
    role,
    facilityId: resolvedFacilityId,
  });

  logActivity(name, role, 'AUTH', `New ${role} account registered: ${email}.`, 'success');

  res.status(201).json({
    token,
    user: {
      id,
      name,
      email,
      role,
      facility_id: resolvedFacilityId,
      facility_name: facilityName,
      created_at: createdAt,
    },
  });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const row = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.facility_id, f.name as facility_name, u.created_at
       FROM users u
       LEFT JOIN facilities f ON u.facility_id = f.id
       WHERE u.id = ?`
    )
    .get(req.user!.userId);
  if (!row) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  res.json({ user: row });
});

// ============================================================================
// DASHBOARD & READ INTELLIGENCE ENDPOINTS
// ============================================================================

app.get('/api/dashboard', requireAuth, (_req, res) => {
  res.json(getDashboardSummary());
});

app.get('/api/forecasts', requireAuth, (_req, res) => {
  res.json({ forecasts: getAllStockoutForecasts() });
});

app.get('/api/expiry', requireAuth, (_req, res) => {
  res.json({ items: getExpiryIntelligence() });
});

// ============================================================================
// INVENTORY MANAGEMENT CRUD
// ============================================================================

app.get('/api/medicines', requireAuth, (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM medicines ORDER BY medicine_name ASC, facility_name ASC')
    .all() as MedicineRow[];
  res.json({ medicines: rows.map(enrichMedicineRow) });
});

app.post(
  '/api/medicines',
  requireAuth,
  requireRoles('Administrator', 'Hospital Manager', 'Inventory Officer'),
  (req: AuthenticatedRequest, res) => {
    const b = req.body ?? {};
    const medicineName = typeof b.medicine_name === 'string' ? b.medicine_name.trim() : '';
    const category = typeof b.category === 'string' ? b.category.trim() : '';
    const batchNumber = typeof b.batch_number === 'string' ? b.batch_number.trim() : '';
    const facilityId = typeof b.facility_id === 'string' ? b.facility_id.trim() : '';
    const availableQty = Number(b.available_quantity);
    const safetyStock = Number(b.minimum_safety_stock);
    const dailyAvg = Number(b.daily_avg_consumption);
    const expiryDate = typeof b.expiry_date === 'string' ? b.expiry_date.trim() : '';
    const supplier = typeof b.supplier === 'string' ? b.supplier.trim() : '';
    const leadTime = Number(b.lead_time_days);
    const unitCost = Number(b.unit_cost ?? 20);
    const storageTemp =
      typeof b.storage_temp === 'string' && b.storage_temp.trim()
        ? b.storage_temp.trim()
        : 'Ambient 15-25°C';

    if (!medicineName || !category || !batchNumber || !facilityId || !expiryDate || !supplier) {
      res.status(400).json({ error: 'All medicine batch fields are required.' });
      return;
    }
    if (!Number.isFinite(availableQty) || availableQty < 0) {
      res.status(400).json({ error: 'Available quantity must be 0 or greater.' });
      return;
    }
    if (!Number.isFinite(safetyStock) || safetyStock < 1) {
      res.status(400).json({ error: 'Minimum safety stock must be at least 1.' });
      return;
    }
    if (!Number.isFinite(dailyAvg) || dailyAvg <= 0) {
      res.status(400).json({ error: 'Daily average consumption must be greater than 0.' });
      return;
    }
    if (!Number.isFinite(leadTime) || leadTime < 1) {
      res.status(400).json({ error: 'Lead time must be at least 1 day.' });
      return;
    }

    const facility = db
      .prepare('SELECT id, name FROM facilities WHERE id = ?')
      .get(facilityId) as { id: string; name: string } | undefined;
    if (!facility) {
      res.status(400).json({ error: 'Selected facility does not exist.' });
      return;
    }

    const id =
      typeof b.id === 'string' && b.id.trim()
        ? b.id.trim().toUpperCase()
        : `MED-${Math.floor(200 + Math.random() * 799)}`;

    const existingId = db.prepare('SELECT id FROM medicines WHERE id = ?').get(id);
    if (existingId) {
      res.status(409).json({ error: `Medicine ID ${id} already exists.` });
      return;
    }

    const now = new Date().toISOString();
    const tx = db.transaction(() => {
      db.prepare(
        `INSERT INTO medicines (
          id, medicine_name, category, batch_number, facility_id, facility_name,
          available_quantity, minimum_safety_stock, daily_avg_consumption,
          expiry_date, supplier, lead_time_days, unit_cost, storage_temp, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        id,
        medicineName,
        category,
        batchNumber,
        facility.id,
        facility.name,
        Math.round(availableQty),
        Math.round(safetyStock),
        Number(dailyAvg.toFixed(2)),
        expiryDate,
        supplier,
        Math.round(leadTime),
        Number(Math.max(1, unitCost).toFixed(2)),
        storageTemp,
        now
      );

      // Seed baseline 60-day history for immediate ML forecasting
      const insertHist = db.prepare(
        `INSERT INTO consumption_history (medicine_id, facility_id, medicine_name, date, units_consumed)
         VALUES (?, ?, ?, ?, ?)`
      );
      for (let d = -60; d <= -1; d += 3) {
        const dt = new Date();
        dt.setUTCDate(dt.getUTCDate() + d);
        const wave = 1 + Math.sin(d * 0.2) * 0.08;
        insertHist.run(
          id,
          facility.id,
          medicineName,
          dt.toISOString().slice(0, 10),
          Number((dailyAvg * wave).toFixed(2))
        );
      }
    });

    tx();
    logActivity(
      req.user!.name,
      req.user!.role,
      'INVENTORY',
      `Added batch ${batchNumber} of ${medicineName} (${availableQty} units) at ${facility.name}.`,
      'success'
    );

    const created = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id) as MedicineRow;
    res.status(201).json({ medicine: enrichMedicineRow(created) });
  }
);

app.put(
  '/api/medicines/:id',
  requireAuth,
  requireRoles('Administrator', 'Hospital Manager', 'Inventory Officer'),
  (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    const existing = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id) as
      | MedicineRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Medicine batch not found.' });
      return;
    }

    const b = req.body ?? {};
    const medicineName =
      typeof b.medicine_name === 'string' && b.medicine_name.trim()
        ? b.medicine_name.trim()
        : existing.medicine_name;
    const category =
      typeof b.category === 'string' && b.category.trim() ? b.category.trim() : existing.category;
    const batchNumber =
      typeof b.batch_number === 'string' && b.batch_number.trim()
        ? b.batch_number.trim()
        : existing.batch_number;
    const facilityId =
      typeof b.facility_id === 'string' && b.facility_id.trim()
        ? b.facility_id.trim()
        : existing.facility_id;
    const availableQty =
      b.available_quantity !== undefined ? Number(b.available_quantity) : existing.available_quantity;
    const safetyStock =
      b.minimum_safety_stock !== undefined
        ? Number(b.minimum_safety_stock)
        : existing.minimum_safety_stock;
    const dailyAvg =
      b.daily_avg_consumption !== undefined
        ? Number(b.daily_avg_consumption)
        : existing.daily_avg_consumption;
    const expiryDate =
      typeof b.expiry_date === 'string' && b.expiry_date.trim()
        ? b.expiry_date.trim()
        : existing.expiry_date;
    const supplier =
      typeof b.supplier === 'string' && b.supplier.trim() ? b.supplier.trim() : existing.supplier;
    const leadTime =
      b.lead_time_days !== undefined ? Number(b.lead_time_days) : existing.lead_time_days;
    const storageTemp =
      typeof b.storage_temp === 'string' && b.storage_temp.trim()
        ? b.storage_temp.trim()
        : existing.storage_temp;

    if (!Number.isFinite(availableQty) || availableQty < 0 || !Number.isFinite(dailyAvg) || dailyAvg <= 0) {
      res.status(400).json({ error: 'Invalid quantity or daily consumption rate.' });
      return;
    }

    const fac = db
      .prepare('SELECT id, name FROM facilities WHERE id = ?')
      .get(facilityId) as { id: string; name: string } | undefined;
    if (!fac) {
      res.status(400).json({ error: 'Target facility not found.' });
      return;
    }

    db.prepare(
      `UPDATE medicines
       SET medicine_name = ?, category = ?, batch_number = ?, facility_id = ?, facility_name = ?,
           available_quantity = ?, minimum_safety_stock = ?, daily_avg_consumption = ?,
           expiry_date = ?, supplier = ?, lead_time_days = ?, storage_temp = ?, updated_at = ?
       WHERE id = ?`
    ).run(
      medicineName,
      category,
      batchNumber,
      fac.id,
      fac.name,
      Math.round(availableQty),
      Math.round(safetyStock),
      Number(dailyAvg.toFixed(2)),
      expiryDate,
      supplier,
      Math.round(leadTime),
      storageTemp,
      new Date().toISOString(),
      id
    );

    logActivity(
      req.user!.name,
      req.user!.role,
      'INVENTORY',
      `Updated ${medicineName} (${batchNumber}) at ${fac.name} — Qty: ${Math.round(availableQty)}.`,
      'info'
    );

    const updated = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id) as MedicineRow;
    res.json({ medicine: enrichMedicineRow(updated) });
  }
);

app.delete(
  '/api/medicines/:id',
  requireAuth,
  requireRoles('Administrator', 'Hospital Manager'),
  (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    const existing = db.prepare('SELECT * FROM medicines WHERE id = ?').get(id) as
      | MedicineRow
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Medicine batch not found.' });
      return;
    }

    db.prepare('DELETE FROM medicines WHERE id = ?').run(id);
    logActivity(
      req.user!.name,
      req.user!.role,
      'INVENTORY',
      `Removed batch ${existing.batch_number} (${existing.medicine_name}) from ${existing.facility_name}.`,
      'warning'
    );

    res.json({ deleted: true, id });
  }
);

// ============================================================================
// SMART REDISTRIBUTION ENGINE
// ============================================================================

app.get('/api/redistributions', requireAuth, (_req, res) => {
  const recommendations = computeRedistributionRecommendations();
  const requests = db
    .prepare('SELECT * FROM redistribution_requests ORDER BY created_at DESC')
    .all();
  res.json({ recommendations, requests });
});

app.post(
  '/api/redistributions',
  requireAuth,
  requireRoles('Administrator', 'Hospital Manager', 'Inventory Officer'),
  (req: AuthenticatedRequest, res) => {
    const donorMedicineId = typeof req.body?.donor_medicine_id === 'string' ? req.body.donor_medicine_id : '';
    const receiverMedicineId =
      typeof req.body?.receiver_medicine_id === 'string' ? req.body.receiver_medicine_id : '';
    const quantity = Number(req.body?.quantity);
    const transportHours = Number(req.body?.transport_hours ?? 2.0);
    const rationale =
      typeof req.body?.rationale === 'string' && req.body.rationale.trim()
        ? req.body.rationale.trim()
        : 'Manual redistribution request submitted for clinical logistics approval.';

    const donor = db.prepare('SELECT * FROM medicines WHERE id = ?').get(donorMedicineId) as
      | MedicineRow
      | undefined;
    const receiver = db.prepare('SELECT * FROM medicines WHERE id = ?').get(receiverMedicineId) as
      | MedicineRow
      | undefined;

    if (!donor || !receiver) {
      res.status(404).json({ error: 'Donor or receiver medicine batch not found.' });
      return;
    }
    if (!Number.isFinite(quantity) || quantity <= 0) {
      res.status(400).json({ error: 'Transfer quantity must be positive.' });
      return;
    }

    // Check expiry safety (>= 21 days)
    const expMs = new Date(donor.expiry_date + 'T00:00:00Z').getTime() - Date.now();
    const expDays = Math.round(expMs / (1000 * 60 * 60 * 24));
    if (expDays < 21) {
      res.status(400).json({
        error: 'Blocked by safety guard: Donor batch is expired or within 21 days of expiry.',
      });
      return;
    }

    // Protect donor safety stock
    const remainingAfter = donor.available_quantity - Math.round(quantity);
    if (remainingAfter < donor.minimum_safety_stock) {
      res.status(400).json({
        error: `Transfer quantity violates donor minimum safety stock (${donor.minimum_safety_stock} units).`,
      });
      return;
    }

    const id = `RED-${Date.now().toString(36).toUpperCase()}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO redistribution_requests (
        id, medicine_name, donor_medicine_id, receiver_medicine_id,
        donor_facility_id, donor_facility_name, receiver_facility_id, receiver_facility_name,
        quantity, donor_remaining_after, donor_safety_stock, transport_hours,
        cold_chain_verified, expiry_date, status, rationale, requested_by, approved_by,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?, NULL, ?, ?)`
    ).run(
      id,
      donor.medicine_name,
      donor.id,
      receiver.id,
      donor.facility_id,
      donor.facility_name,
      receiver.facility_id,
      receiver.facility_name,
      Math.round(quantity),
      remainingAfter,
      donor.minimum_safety_stock,
      Number(transportHours.toFixed(1)),
      1,
      donor.expiry_date,
      rationale,
      req.user!.name,
      now,
      now
    );

    logActivity(
      req.user!.name,
      req.user!.role,
      'REDISTRIBUTION',
      `Created transfer proposal ${id}: ${Math.round(quantity)} units of ${donor.medicine_name} (${donor.facility_name} -> ${receiver.facility_name}).`,
      'warning'
    );

    const created = db.prepare('SELECT * FROM redistribution_requests WHERE id = ?').get(id);
    res.status(201).json({ request: created });
  }
);

app.patch(
  '/api/redistributions/:id/status',
  requireAuth,
  requireRoles('Administrator', 'Hospital Manager'),
  (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    const nextStatus = typeof req.body?.status === 'string' ? req.body.status : '';
    if (!['Approved', 'Rejected', 'Completed'].includes(nextStatus)) {
      res.status(400).json({ error: 'Invalid status transition.' });
      return;
    }

    const existing = db
      .prepare('SELECT * FROM redistribution_requests WHERE id = ?')
      .get(id) as
      | {
          id: string;
          medicine_name: string;
          donor_medicine_id: string;
          receiver_medicine_id: string;
          donor_facility_name: string;
          receiver_facility_name: string;
          quantity: number;
          status: string;
        }
      | undefined;

    if (!existing) {
      res.status(404).json({ error: 'Redistribution request not found.' });
      return;
    }

    const now = new Date().toISOString();

    const tx = db.transaction(() => {
      if (
        (nextStatus === 'Approved' || nextStatus === 'Completed') &&
        existing.status === 'Pending'
      ) {
        const donor = db
          .prepare('SELECT * FROM medicines WHERE id = ?')
          .get(existing.donor_medicine_id) as MedicineRow | undefined;
        const receiver = db
          .prepare('SELECT * FROM medicines WHERE id = ?')
          .get(existing.receiver_medicine_id) as MedicineRow | undefined;

        if (!donor || !receiver) {
          throw new Error('Associated medicine batches no longer exist.');
        }
        if (donor.available_quantity - existing.quantity < donor.minimum_safety_stock) {
          throw new Error(
            `Cannot approve: donor stock (${donor.available_quantity}) would drop below safety stock (${donor.minimum_safety_stock}).`
          );
        }

        // Execute stock transfer on approval/completion
        db.prepare('UPDATE medicines SET available_quantity = available_quantity - ?, updated_at = ? WHERE id = ?').run(
          existing.quantity,
          now,
          donor.id
        );
        db.prepare('UPDATE medicines SET available_quantity = available_quantity + ?, updated_at = ? WHERE id = ?').run(
          existing.quantity,
          now,
          receiver.id
        );
      }

      db.prepare(
        'UPDATE redistribution_requests SET status = ?, approved_by = ?, updated_at = ? WHERE id = ?'
      ).run(nextStatus, req.user!.name, now, id);
    });

    try {
      tx();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Transfer transaction failed.';
      res.status(400).json({ error: msg });
      return;
    }

    logActivity(
      req.user!.name,
      req.user!.role,
      'REDISTRIBUTION',
      `${nextStatus} transfer ${id}: ${existing.quantity} units of ${existing.medicine_name} (${existing.donor_facility_name} -> ${existing.receiver_facility_name}).`,
      nextStatus === 'Rejected' ? 'warning' : 'success'
    );

    const updated = db.prepare('SELECT * FROM redistribution_requests WHERE id = ?').get(id);
    res.json({ request: updated });
  }
);

// ============================================================================
// INTELLIGENT PROCUREMENT
// ============================================================================

app.get('/api/procurement', requireAuth, (_req, res) => {
  const recommendations = computeProcurementRecommendations();
  const orders = db.prepare('SELECT * FROM purchase_orders ORDER BY created_at DESC').all();
  res.json({ recommendations, orders });
});

app.post(
  '/api/procurement',
  requireAuth,
  requireRoles('Administrator', 'Hospital Manager', 'Inventory Officer'),
  (req: AuthenticatedRequest, res) => {
    const medicineId = typeof req.body?.medicine_id === 'string' ? req.body.medicine_id : '';
    const orderedQty = Number(req.body?.ordered_quantity);

    const med = db.prepare('SELECT * FROM medicines WHERE id = ?').get(medicineId) as
      | MedicineRow
      | undefined;
    if (!med) {
      res.status(404).json({ error: 'Medicine batch not found.' });
      return;
    }
    if (!Number.isFinite(orderedQty) || orderedQty < 1) {
      res.status(400).json({ error: 'Order quantity must be at least 1.' });
      return;
    }

    const id = `PO-${Date.now().toString(36).toUpperCase()}`;
    const now = new Date();
    const deliveryDate = new Date(now);
    deliveryDate.setUTCDate(deliveryDate.getUTCDate() + med.lead_time_days);
    const estimatedCost = Number((Math.round(orderedQty) * med.unit_cost).toFixed(2));

    db.prepare(
      `INSERT INTO purchase_orders (
        id, medicine_id, medicine_name, facility_id, facility_name, supplier,
        ordered_quantity, estimated_cost, lead_time_days, expected_delivery_date,
        status, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?, ?)`
    ).run(
      id,
      med.id,
      med.medicine_name,
      med.facility_id,
      med.facility_name,
      med.supplier,
      Math.round(orderedQty),
      estimatedCost,
      med.lead_time_days,
      deliveryDate.toISOString().slice(0, 10),
      req.user!.name,
      now.toISOString()
    );

    logActivity(
      req.user!.name,
      req.user!.role,
      'PROCUREMENT',
      `Created Purchase Order ${id} for ${Math.round(orderedQty)} units of ${med.medicine_name} ($${estimatedCost.toLocaleString()}).`,
      'info'
    );

    const order = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    res.status(201).json({ order });
  }
);

app.patch(
  '/api/procurement/:id/status',
  requireAuth,
  requireRoles('Administrator', 'Hospital Manager'),
  (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    const status = typeof req.body?.status === 'string' ? req.body.status : '';
    if (!['Pending', 'In Transit', 'Delivered', 'Cancelled'].includes(status)) {
      res.status(400).json({ error: 'Invalid purchase order status.' });
      return;
    }

    const po = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id) as
      | { id: string; medicine_id: string; medicine_name: string; ordered_quantity: number; status: string }
      | undefined;
    if (!po) {
      res.status(404).json({ error: 'Purchase order not found.' });
      return;
    }

    const tx = db.transaction(() => {
      if (status === 'Delivered' && po.status !== 'Delivered') {
        db.prepare(
          'UPDATE medicines SET available_quantity = available_quantity + ?, updated_at = ? WHERE id = ?'
        ).run(po.ordered_quantity, new Date().toISOString(), po.medicine_id);
      }
      db.prepare('UPDATE purchase_orders SET status = ? WHERE id = ?').run(status, id);
    });

    tx();
    logActivity(
      req.user!.name,
      req.user!.role,
      'PROCUREMENT',
      `Updated Purchase Order ${id} (${po.medicine_name}) status to ${status}.`,
      status === 'Delivered' ? 'success' : 'info'
    );

    const updated = db.prepare('SELECT * FROM purchase_orders WHERE id = ?').get(id);
    res.json({ order: updated });
  }
);

// ============================================================================
// FACILITIES & USER MANAGEMENT
// ============================================================================

app.get('/api/facilities', requireAuth, (_req, res) => {
  const rows = db.prepare('SELECT * FROM facilities ORDER BY id ASC').all() as Array<{
    id: string;
    name: string;
    city: string;
    type: string;
    bed_capacity: number;
    cold_chain_capable: number;
    transport_zone: string;
    created_at: string;
  }>;
  res.json({
    facilities: rows.map((f) => ({
      ...f,
      cold_chain_capable: Boolean(f.cold_chain_capable),
    })),
  });
});

app.post(
  '/api/facilities',
  requireAuth,
  requireRoles('Administrator'),
  (req: AuthenticatedRequest, res) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const city = typeof req.body?.city === 'string' ? req.body.city.trim() : '';
    const type = typeof req.body?.type === 'string' ? req.body.type.trim() : 'Community Hospital';
    const bedCapacity = Number(req.body?.bed_capacity ?? 150);
    const coldChain = Boolean(req.body?.cold_chain_capable);
    const transportZone =
      typeof req.body?.transport_zone === 'string' ? req.body.transport_zone.trim() : 'Zone B';

    if (!name || !city || !Number.isFinite(bedCapacity) || bedCapacity < 10) {
      res.status(400).json({ error: 'Facility name, city, and valid bed capacity (>= 10) are required.' });
      return;
    }

    const id = `FAC-${Math.floor(10 + Math.random() * 89)}`;
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO facilities (id, name, city, type, bed_capacity, cold_chain_capable, transport_zone, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(id, name, city, type, Math.round(bedCapacity), coldChain ? 1 : 0, transportZone, now);

    logActivity(
      req.user!.name,
      req.user!.role,
      'FACILITY',
      `Registered new healthcare facility: ${name} (${city}, ${Math.round(bedCapacity)} beds).`,
      'success'
    );

    res.status(201).json({
      facility: {
        id,
        name,
        city,
        type,
        bed_capacity: Math.round(bedCapacity),
        cold_chain_capable: coldChain,
        transport_zone: transportZone,
        created_at: now,
      },
    });
  }
);

app.get('/api/users', requireAuth, requireRoles('Administrator', 'Hospital Manager'), (_req, res) => {
  const users = db
    .prepare(
      `SELECT u.id, u.name, u.email, u.role, u.facility_id, f.name as facility_name, u.created_at
       FROM users u
       LEFT JOIN facilities f ON u.facility_id = f.id
       ORDER BY u.created_at ASC`
    )
    .all();
  res.json({ users });
});

app.patch(
  '/api/users/:id/role',
  requireAuth,
  requireRoles('Administrator'),
  (req: AuthenticatedRequest, res) => {
    const id = req.params.id;
    const role = typeof req.body?.role === 'string' ? req.body.role : '';
    if (!['Administrator', 'Hospital Manager', 'Inventory Officer'].includes(role)) {
      res.status(400).json({ error: 'Invalid role.' });
      return;
    }

    const target = db.prepare('SELECT id, name FROM users WHERE id = ?').get(id) as
      | { id: string; name: string }
      | undefined;
    if (!target) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, id);
    logActivity(
      req.user!.name,
      req.user!.role,
      'AUTH',
      `Updated role for ${target.name} to ${role}.`,
      'info'
    );

    const updated = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, u.facility_id, f.name as facility_name, u.created_at
         FROM users u
         LEFT JOIN facilities f ON u.facility_id = f.id
         WHERE u.id = ?`
      )
      .get(id);
    res.json({ user: updated });
  }
);

// ============================================================================
// AI DECISION ASSISTANT (Server-Side @google/genai Proxy)
// ============================================================================

function getLiveSupplyContextSnapshot(): string {
  const forecasts = getAllStockoutForecasts().slice(0, 8);
  const expiry = getExpiryIntelligence()
    .filter((e) => e.expiry_bucket !== 'Safe (>90 Days)')
    .slice(0, 8);
  const redist = computeRedistributionRecommendations().slice(0, 5);

  return JSON.stringify(
    {
      critical_and_watch_forecasts: forecasts.map((f) => ({
        medicine_name: f.medicine_name,
        facility: f.facility_name,
        qty: f.available_quantity,
        safety_stock: f.minimum_safety_stock,
        ml_days_remaining: f.ml_days_remaining,
        ml_shortage_probability: f.ml_shortage_probability,
        expected_stockout_date: f.ml_expected_stockout_date,
        risk: f.ml_risk_category,
      })),
      expiry_alerts: expiry.map((e) => ({
        medicine_name: e.medicine_name,
        batch: e.batch_number,
        facility: e.facility_name,
        days_until_expiry: e.days_until_expiry,
        wastage_units: e.potential_wastage_units,
        wastage_value: e.potential_wastage_value,
        bucket: e.expiry_bucket,
      })),
      top_redistribution_matches: redist.map((r) => ({
        medicine_name: r.medicine_name,
        donor: r.donor_facility_name,
        receiver: r.receiver_facility_name,
        recommended_qty: r.recommended_quantity,
        transport_hours: r.transport_hours,
        priority: r.priority,
      })),
    },
    null,
    2
  );
}

app.post('/api/ai/analyze', requireAuth, async (req: AuthenticatedRequest, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets to run AI supply briefings.',
    });
    return;
  }

  const focusQuery =
    typeof req.body?.prompt === 'string' && req.body.prompt.trim()
      ? req.body.prompt.trim()
      : 'Analyze current network-wide stockout risks, near-expiry batches, and highest-impact hospital-to-hospital redistribution opportunities.';

  const contextSnapshot = getLiveSupplyContextSnapshot();

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Focus Request: ${focusQuery}\n\nLive Hospital Supply Network Snapshot:\n${contextSnapshot}`,
      config: {
        systemInstruction:
          'You are the MediStock AI Supply Intelligence Decision Assistant. Ground every statement strictly in the provided live hospital supply JSON snapshot. Never fabricate medicine quantities, never claim clinical or medical validation, and always remind operators that redistribution or procurement actions remain subject to physical stock, expiry, cold-chain, and transport verification. Keep explanations crisp, objective, and actionable.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: { type: Type.STRING },
            priority_level: { type: Type.STRING, enum: ['Critical', 'High', 'Moderate'] },
            summary: { type: Type.STRING },
            affected_facilities: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            risk_explanations: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            recommended_actions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  action: { type: Type.STRING },
                  target_facility: { type: Type.STRING },
                  quantity: { type: Type.STRING },
                  rationale: { type: Type.STRING },
                },
                required: ['action', 'target_facility', 'quantity', 'rationale'],
              },
            },
            expected_benefits: { type: Type.STRING },
            verification_note: { type: Type.STRING },
          },
          required: [
            'headline',
            'priority_level',
            'summary',
            'affected_facilities',
            'risk_explanations',
            'recommended_actions',
            'expected_benefits',
            'verification_note',
          ],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    logActivity(
      req.user!.name,
      req.user!.role,
      'AI_ANALYSIS',
      `Generated AI Decision Briefing: "${parsed.headline ?? focusQuery.slice(0, 60)}"`,
      'info'
    );
    res.json({ analysis: parsed });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'AI Decision Assistant request failed.';
    res.status(502).json({ error: `AI Service Error: ${message}` });
  }
});

app.post('/api/ai/chat', requireAuth, async (req: AuthenticatedRequest, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    res.status(503).json({
      error:
        'GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets.',
    });
    return;
  }

  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question) {
    res.status(400).json({ error: 'Please enter a supply chain question.' });
    return;
  }

  const contextSnapshot = getLiveSupplyContextSnapshot();

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Supply Network Data:\n${contextSnapshot}\n\nOperator Question: ${question}`,
      config: {
        systemInstruction:
          'You are the MediStock AI Supply Assistant. Answer concisely in 2-4 plain sentences based strictly on the provided live hospital supply data. Never recommend transferring expired medicines, never invent figures, and note that actions require authorized human verification.',
      },
    });

    res.json({ answer: response.text ?? 'No response generated.' });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to reach Gemini API.';
    res.status(502).json({ error: `AI Service Error: ${message}` });
  }
});

// ============================================================================
// VITE MIDDLEWARE & STATIC SERVING ON PORT 3000
// ============================================================================

async function startServer() {
  const port = Number(process.env.PORT || 3000);
  const distDir = path.resolve(process.cwd(), 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (fs.existsSync(distDir) && process.env.VITE_DEV !== '1');

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (isProd) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`MediStock AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
