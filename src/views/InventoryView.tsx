import { useMemo, useState, type FormEvent } from 'react';
import { Edit3, Plus, Search, Trash2, X } from 'lucide-react';
import { StatusBadge } from '../components/NeonUI.tsx';
import type { Facility, MedicineBatch, StockStatus, UserRole } from '../types.ts';

interface MedicineFormState {
  id: string;
  medicine_name: string;
  category: string;
  batch_number: string;
  facility_id: string;
  available_quantity: string;
  minimum_safety_stock: string;
  daily_avg_consumption: string;
  expiry_date: string;
  supplier: string;
  lead_time_days: string;
  unit_cost: string;
  storage_temp: string;
}

const CATEGORIES = [
  'Antibiotics',
  'Critical Care',
  'Cardiovascular',
  'Insulin & Endocrine',
  'Analgesics',
  'Oncology',
  'Vaccines & Biologics',
  'Emergency & IV Fluids',
];

export function InventoryView({
  medicines,
  facilities,
  role,
  onCreate,
  onUpdate,
  onDelete,
}: {
  medicines: MedicineBatch[];
  facilities: Facility[];
  role: UserRole;
  onCreate: (payload: Record<string, unknown>) => Promise<void>;
  onUpdate: (id: string, payload: Record<string, unknown>) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [search, setSearch] = useState('');
  const [facilityFilter, setFacilityFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | StockStatus | 'NEAR_EXPIRY'>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [form, setForm] = useState<MedicineFormState>({
    id: '',
    medicine_name: '',
    category: CATEGORIES[0],
    batch_number: '',
    facility_id: facilities[0]?.id ?? 'FAC-01',
    available_quantity: '100',
    minimum_safety_stock: '30',
    daily_avg_consumption: '3.0',
    expiry_date: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
    supplier: 'AstraMed Pharma',
    lead_time_days: '5',
    unit_cost: '25.00',
    storage_temp: 'Ambient 15-25°C',
  });

  const canDelete = role === 'Administrator' || role === 'Hospital Manager';

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return medicines.filter((m) => {
      if (facilityFilter !== 'ALL' && m.facility_id !== facilityFilter) return false;
      if (categoryFilter !== 'ALL' && m.category !== categoryFilter) return false;
      if (statusFilter === 'NEAR_EXPIRY') {
        if (m.days_until_expiry > 60) return false;
      } else if (statusFilter !== 'ALL' && m.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        m.id.toLowerCase().includes(q) ||
        m.medicine_name.toLowerCase().includes(q) ||
        m.batch_number.toLowerCase().includes(q) ||
        m.facility_name.toLowerCase().includes(q) ||
        m.supplier.toLowerCase().includes(q)
      );
    });
  }, [medicines, search, facilityFilter, categoryFilter, statusFilter]);

  const openAddModal = () => {
    setEditingId(null);
    setFormError(null);
    setForm({
      id: '',
      medicine_name: '',
      category: CATEGORIES[0],
      batch_number: `BCH-${Math.floor(1000 + Math.random() * 8999)}`,
      facility_id: facilities[0]?.id ?? 'FAC-01',
      available_quantity: '80',
      minimum_safety_stock: '30',
      daily_avg_consumption: '2.5',
      expiry_date: new Date(Date.now() + 180 * 86400000).toISOString().slice(0, 10),
      supplier: 'AstraMed Pharma',
      lead_time_days: '5',
      unit_cost: '24.00',
      storage_temp: 'Ambient 15-25°C',
    });
    setModalOpen(true);
  };

  const openEditModal = (m: MedicineBatch) => {
    setEditingId(m.id);
    setFormError(null);
    setForm({
      id: m.id,
      medicine_name: m.medicine_name,
      category: m.category,
      batch_number: m.batch_number,
      facility_id: m.facility_id,
      available_quantity: String(m.available_quantity),
      minimum_safety_stock: String(m.minimum_safety_stock),
      daily_avg_consumption: String(m.daily_avg_consumption),
      expiry_date: m.expiry_date,
      supplier: m.supplier,
      lead_time_days: String(m.lead_time_days),
      unit_cost: String(m.unit_cost),
      storage_temp: m.storage_temp,
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!form.medicine_name.trim() || !form.batch_number.trim() || !form.supplier.trim()) {
      setFormError('Medicine name, batch number, and supplier are required.');
      return;
    }

    const qty = Number(form.available_quantity);
    const safety = Number(form.minimum_safety_stock);
    const daily = Number(form.daily_avg_consumption);
    const lead = Number(form.lead_time_days);
    const cost = Number(form.unit_cost);

    if (!Number.isFinite(qty) || qty < 0 || !Number.isFinite(safety) || safety < 1 || !Number.isFinite(daily) || daily <= 0) {
      setFormError('Quantities must be valid positive numbers (daily consumption > 0).');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        id: form.id.trim() || undefined,
        medicine_name: form.medicine_name.trim(),
        category: form.category,
        batch_number: form.batch_number.trim(),
        facility_id: form.facility_id,
        available_quantity: qty,
        minimum_safety_stock: safety,
        daily_avg_consumption: daily,
        expiry_date: form.expiry_date,
        supplier: form.supplier.trim(),
        lead_time_days: lead,
        unit_cost: cost,
        storage_temp: form.storage_temp,
      };
      if (editingId) {
        await onUpdate(editingId, payload);
      } else {
        await onCreate(payload);
      }
      setModalOpen(false);
    } catch (err: unknown) {
      setFormError(err instanceof Error ? err.message : 'Unable to save medicine batch.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="neon-panel-static rounded-xl p-4 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-[#91ADA0] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search medicine ID, name, batch, supplier..."
              className="neon-input w-full rounded-lg pl-9 pr-3 py-2 text-sm"
            />
          </div>

          <select
            value={facilityFilter}
            onChange={(e) => setFacilityFilter(e.target.value)}
            className="neon-input rounded-lg px-3 py-2 text-sm"
          >
            <option value="ALL">All Facilities ({facilities.length})</option>
            {facilities.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="neon-input rounded-lg px-3 py-2 text-sm"
          >
            <option value="ALL">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="neon-btn-primary inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Add Medicine Batch
        </button>
      </div>

      {/* Segmented Status Filter */}
      <div className="flex flex-wrap items-center gap-2">
        {(['ALL', 'Critical', 'Warning', 'Normal', 'Surplus', 'NEAR_EXPIRY'] as const).map((st) => {
          const active = statusFilter === st;
          const label = st === 'NEAR_EXPIRY' ? 'Expiring <= 60d' : st === 'ALL' ? 'All Batches' : st;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'bg-[#00FF9C]/20 text-[#00FF9C] border border-[#00FF9C]/55 shadow-[0_0_14px_-4px_rgba(0,255,156,0.45)]'
                  : 'bg-[#091712] text-[#91ADA0] border border-[#00D9A6]/18 hover:text-[#F2FFF8]'
              }`}
            >
              {label}
            </button>
          );
        })}
        <span className="text-xs text-[#91ADA0] ml-auto font-mono-tabular">
          Showing {filtered.length} of {medicines.length} batches
        </span>
      </div>

      {/* Inventory Table */}
      <div className="neon-panel-static rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#00FF9C]/20 bg-[#050D0B]/70 text-[11px] font-semibold text-[#91ADA0] uppercase tracking-wider">
                <th className="py-3 px-4">ID &amp; Medicine</th>
                <th className="py-3 px-4">Batch &amp; Facility</th>
                <th className="py-3 px-4 text-right">Stock / Safety</th>
                <th className="py-3 px-4 text-right">Daily Avg</th>
                <th className="py-3 px-4">Expiry &amp; Lead</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#00D9A6]/10 text-sm">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-[#91ADA0]">
                    No medicine batches match your active filters. Adjust filters or add a new batch.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => {
                  const pct = Math.min(
                    100,
                    Math.round((m.available_quantity / Math.max(1, m.minimum_safety_stock * 2)) * 100)
                  );
                  const barColor =
                    m.status === 'Critical'
                      ? 'bg-[#FF4D6D]'
                      : m.status === 'Warning'
                      ? 'bg-[#FFD700]'
                      : 'bg-[#00FF9C]';
                  const nearExpiry = m.days_until_expiry <= 30;

                  return (
                    <tr
                      key={m.id}
                      className={`hover:bg-[#00FF9C]/[0.04] transition-colors ${
                        m.status === 'Critical' ? 'bg-[#FF4D6D]/[0.04]' : ''
                      }`}
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-[#F2FFF8]">{m.medicine_name}</div>
                        <div className="text-xs text-[#91ADA0] font-mono-tabular">
                          {m.id} · {m.category}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-xs font-mono-tabular text-[#00D9A6]">{m.batch_number}</div>
                        <div className="text-xs text-[#91ADA0]">{m.facility_name}</div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="font-mono-tabular font-bold text-[#F2FFF8]">
                          {m.available_quantity}{' '}
                          <span className="text-xs font-normal text-[#91ADA0]">
                            / {m.minimum_safety_stock}
                          </span>
                        </div>
                        <div className="w-24 h-1.5 bg-[#050D0B] rounded-full overflow-hidden ml-auto mt-1.5">
                          <div
                            className={`h-full rounded-full ${barColor}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular text-[#F2FFF8]">
                        {m.daily_avg_consumption}/d
                        <div className="text-[11px] text-[#91ADA0]">
                          {m.days_of_stock_remaining}d left
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <div
                          className={`text-xs font-mono-tabular font-semibold ${
                            m.days_until_expiry < 0
                              ? 'text-[#FF4D6D]'
                              : nearExpiry
                              ? 'text-[#FFD700]'
                              : 'text-[#F2FFF8]'
                          }`}
                        >
                          {m.expiry_date} (
                          {m.days_until_expiry < 0
                            ? `${Math.abs(m.days_until_expiry)}d expired`
                            : `${m.days_until_expiry}d`}
                          )
                        </div>
                        <div className="text-[11px] text-[#91ADA0]">Lead: {m.lead_time_days}d</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#91ADA0]">
                        <div className="text-[#F2FFF8]">{m.supplier}</div>
                        <div>{m.storage_temp}</div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusBadge status={m.status} />
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(m)}
                            title="Edit medicine batch"
                            className="p-2 rounded-lg text-[#00D9A6] hover:bg-[#00FF9C]/12 transition-colors cursor-pointer"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {canDelete && (
                            confirmDeleteId === m.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await onDelete(m.id);
                                    setConfirmDeleteId(null);
                                  }}
                                  className="px-2 py-1 rounded bg-[#FF4D6D] text-[#050D0B] text-xs font-bold cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1 rounded bg-[#0D241D] text-[#91ADA0] text-xs cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(m.id)}
                                title="Delete medicine batch"
                                className="p-2 rounded-lg text-[#FF4D6D] hover:bg-[#FF4D6D]/15 transition-colors cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#050D0B]/80 backdrop-blur-sm">
          <div className="neon-panel-static w-full max-w-2xl rounded-2xl p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display text-lg font-bold text-[#F2FFF8]">
                {editingId ? `Edit Batch ${editingId}` : 'Register New Medicine Batch'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#91ADA0] hover:text-[#F2FFF8] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mb-4 p-3 rounded-lg bg-[#FF4D6D]/15 border border-[#FF4D6D]/45 text-xs text-[#FF4D6D]">
                {formError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {!editingId && (
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Medicine ID (optional)</label>
                  <input
                    type="text"
                    value={form.id}
                    onChange={(e) => setForm({ ...form, id: e.target.value })}
                    placeholder="Auto-generated if blank"
                    className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div className={editingId ? 'sm:col-span-2' : ''}>
                <label className="block text-xs text-[#91ADA0] mb-1">Medicine Name *</label>
                <input
                  type="text"
                  required
                  value={form.medicine_name}
                  onChange={(e) => setForm({ ...form, medicine_name: e.target.value })}
                  placeholder="e.g., Meropenem 1g IV"
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Category *</label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Batch Number *</label>
                <input
                  type="text"
                  required
                  value={form.batch_number}
                  onChange={(e) => setForm({ ...form, batch_number: e.target.value })}
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Facility *</label>
                <select
                  value={form.facility_id}
                  onChange={(e) => setForm({ ...form, facility_id: e.target.value })}
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                >
                  {facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Available Quantity *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={form.available_quantity}
                  onChange={(e) => setForm({ ...form, available_quantity: e.target.value })}
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Minimum Safety Stock *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.minimum_safety_stock}
                  onChange={(e) => setForm({ ...form, minimum_safety_stock: e.target.value })}
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Daily Avg Consumption *</label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={form.daily_avg_consumption}
                  onChange={(e) => setForm({ ...form, daily_avg_consumption: e.target.value })}
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Expiry Date *</label>
                <input
                  type="date"
                  required
                  value={form.expiry_date}
                  onChange={(e) => setForm({ ...form, expiry_date: e.target.value })}
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Supplier *</label>
                <input
                  type="text"
                  required
                  value={form.supplier}
                  onChange={(e) => setForm({ ...form, supplier: e.target.value })}
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Lead Time (Days) *</label>
                <input
                  type="number"
                  min={1}
                  required
                  value={form.lead_time_days}
                  onChange={(e) => setForm({ ...form, lead_time_days: e.target.value })}
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Storage Requirement</label>
                <select
                  value={form.storage_temp}
                  onChange={(e) => setForm({ ...form, storage_temp: e.target.value })}
                  className="neon-input w-full rounded-lg px-3 py-2 text-sm"
                >
                  <option value="Ambient 15-25°C">Ambient 15-25°C</option>
                  <option value="Cold Chain 2-8°C">Cold Chain 2-8°C</option>
                </select>
              </div>

              <div className="sm:col-span-2 flex justify-end gap-3 pt-3 border-t border-[#00D9A6]/15">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="neon-btn-secondary px-4 py-2 rounded-lg text-xs cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="neon-btn-primary px-5 py-2 rounded-lg text-xs cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : editingId ? 'Save Changes' : 'Create Batch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
