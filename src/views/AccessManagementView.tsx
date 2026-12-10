import { useState, type FormEvent } from 'react';
import { Building2, KeyRound, Plus, ShieldCheck, Users } from 'lucide-react';
import { StatusBadge } from '../components/NeonUI.tsx';
import type { Facility, UserProfile, UserRole } from '../types.ts';

const PERMISSIONS_MATRIX: Array<{
  capability: string;
  admin: boolean;
  manager: boolean;
  officer: boolean;
}> = [
  { capability: 'View Dashboards, Forecasts & Expiry Alerts', admin: true, manager: true, officer: true },
  { capability: 'Add & Update Medicine Batches', admin: true, manager: true, officer: true },
  { capability: 'Propose Hospital-to-Hospital Redistributions', admin: true, manager: true, officer: true },
  { capability: 'Approve / Reject & Execute Stock Transfers', admin: true, manager: true, officer: false },
  { capability: 'Delete Medicine Batches & Manage PO Delivery', admin: true, manager: true, officer: false },
  { capability: 'Register Healthcare Facilities & Assign User Roles', admin: true, manager: false, officer: false },
];

export function AccessManagementView({
  currentUser,
  facilities,
  users,
  onCreateFacility,
  onChangeUserRole,
  onSwitchToAuth,
}: {
  currentUser: UserProfile;
  facilities: Facility[];
  users: UserProfile[];
  onCreateFacility: (payload: {
    name: string;
    city: string;
    type: string;
    bed_capacity: number;
    cold_chain_capable: boolean;
    transport_zone: string;
  }) => Promise<void>;
  onChangeUserRole: (userId: string, role: UserRole) => Promise<void>;
  onSwitchToAuth: () => void;
}) {
  const [facName, setFacName] = useState('');
  const [facCity, setFacCity] = useState('');
  const [facType, setFacType] = useState('Community Hospital');
  const [facBeds, setFacBeds] = useState('180');
  const [facCold, setFacCold] = useState(true);
  const [facZone, setFacZone] = useState('Zone B');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isAdmin = currentUser.role === 'Administrator';

  const handleAddFacility = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!facName.trim() || !facCity.trim()) {
      setErrorMsg('Facility name and city are required.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateFacility({
        name: facName.trim(),
        city: facCity.trim(),
        type: facType,
        bed_capacity: Number(facBeds) || 150,
        cold_chain_capable: facCold,
        transport_zone: facZone,
      });
      setFacName('');
      setFacCity('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to register facility.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Current User Card + Demo Credentials Reminder */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 neon-panel-static rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="text-xs text-[#00D9A6]">Signed-In Operator</div>
              <h3 className="font-display text-xl font-bold text-[#F2FFF8] mt-1">
                {currentUser.name}
              </h3>
              <p className="text-xs text-[#91ADA0] mt-0.5">{currentUser.email}</p>
              <p className="text-xs text-[#00FF9C] mt-2">
                Assigned Facility: {currentUser.facility_name ?? 'All Network Facilities'}
              </p>
            </div>
            <StatusBadge status={currentUser.role} />
          </div>

          <div className="pt-3 border-t border-[#00D9A6]/15 flex items-center justify-between gap-3">
            <span className="text-xs text-[#91ADA0]">
              Switch role or register a new user account
            </span>
            <button
              type="button"
              onClick={onSwitchToAuth}
              className="neon-btn-secondary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#FFD700]" />
              Account Portal
            </button>
          </div>
        </div>

        {/* Role-Based Permissions Matrix */}
        <div className="lg:col-span-7 neon-panel-static rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="w-4 h-4 text-[#00FF9C]" />
            <h3 className="font-display font-bold text-sm text-[#F2FFF8]">
              Role-Based Access Control (RBAC) Matrix
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#00FF9C]/20 text-[#91ADA0]">
                  <th className="py-2 pr-3">Capability</th>
                  <th className="py-2 px-3 text-center">Administrator</th>
                  <th className="py-2 px-3 text-center">Hospital Manager</th>
                  <th className="py-2 px-3 text-center">Inventory Officer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#00D9A6]/10">
                {PERMISSIONS_MATRIX.map((row) => (
                  <tr key={row.capability}>
                    <td className="py-2 pr-3 text-[#F2FFF8]">{row.capability}</td>
                    <td className="py-2 px-3 text-center font-mono-tabular">
                      {row.admin ? (
                        <span className="text-[#00FF9C]">Allowed</span>
                      ) : (
                        <span className="text-[#91ADA0]">—</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-center font-mono-tabular">
                      {row.manager ? (
                        <span className="text-[#00FF9C]">Allowed</span>
                      ) : (
                        <span className="text-[#91ADA0]">—</span>
                      )}
                    </td>
                    <td className="py-2 px-3 text-center font-mono-tabular">
                      {row.officer ? (
                        <span className="text-[#00FF9C]">Allowed</span>
                      ) : (
                        <span className="text-[#FF4D6D]">Restricted</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Healthcare Facilities Management */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 neon-panel-static rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#00D9A6]/15 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#00D9A6]" />
              <h3 className="font-display font-bold text-sm text-[#F2FFF8]">
                Healthcare Facility Network ({facilities.length})
              </h3>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#00FF9C]/20 bg-[#050D0B]/70 text-[11px] font-semibold text-[#91ADA0] uppercase">
                  <th className="py-3 px-4">ID &amp; Facility</th>
                  <th className="py-3 px-4">City &amp; Type</th>
                  <th className="py-3 px-4 text-right">Beds</th>
                  <th className="py-3 px-4">Cold Chain</th>
                  <th className="py-3 px-4">Zone</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#00D9A6]/10">
                {facilities.map((f) => (
                  <tr key={f.id} className="hover:bg-[#00FF9C]/[0.04]">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#F2FFF8]">{f.name}</div>
                      <div className="text-xs font-mono-tabular text-[#00D9A6]">{f.id}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#91ADA0]">
                      <div>{f.city}</div>
                      <div>{f.type}</div>
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-[#F2FFF8]">
                      {f.bed_capacity}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {f.cold_chain_capable ? (
                        <span className="text-[#00FF9C] font-semibold">Verified 2-8°C</span>
                      ) : (
                        <span className="text-[#FFD700] font-semibold">Ambient Only</span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-xs text-[#F2FFF8]">
                      {f.transport_zone}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Register Facility (Admin Only) */}
        <div className="lg:col-span-4 neon-panel-static rounded-xl p-5">
          <div className="flex items-center gap-2 mb-3">
            <Plus className="w-4 h-4 text-[#00FF9C]" />
            <h3 className="font-display font-bold text-sm text-[#F2FFF8]">
              Add Healthcare Facility
            </h3>
          </div>
          {!isAdmin ? (
            <p className="text-xs text-[#91ADA0]">
              Only Administrators can register new facilities. Switch to the Administrator role via
              Account Portal to unlock facility provisioning.
            </p>
          ) : (
            <form onSubmit={handleAddFacility} className="space-y-3">
              {errorMsg && (
                <div className="p-2.5 rounded bg-[#FF4D6D]/15 border border-[#FF4D6D]/45 text-xs text-[#FF4D6D]">
                  {errorMsg}
                </div>
              )}
              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Facility Name *</label>
                <input
                  type="text"
                  required
                  value={facName}
                  onChange={(e) => setFacName(e.target.value)}
                  placeholder="e.g., Lakeside Medical Pavilion"
                  className="neon-input w-full rounded-lg px-3 py-2 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">City *</label>
                  <input
                    type="text"
                    required
                    value={facCity}
                    onChange={(e) => setFacCity(e.target.value)}
                    placeholder="Chicago"
                    className="neon-input w-full rounded-lg px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Bed Capacity</label>
                  <input
                    type="number"
                    min={10}
                    value={facBeds}
                    onChange={(e) => setFacBeds(e.target.value)}
                    className="neon-input w-full rounded-lg px-3 py-2 text-xs"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Facility Type</label>
                  <select
                    value={facType}
                    onChange={(e) => setFacType(e.target.value)}
                    className="neon-input w-full rounded-lg px-3 py-2 text-xs"
                  >
                    <option value="Tertiary Care">Tertiary Care</option>
                    <option value="Trauma Center">Trauma Center</option>
                    <option value="Community Hospital">Community Hospital</option>
                    <option value="Specialty Institute">Specialty Institute</option>
                    <option value="Regional Clinic">Regional Clinic</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Transport Zone</label>
                  <select
                    value={facZone}
                    onChange={(e) => setFacZone(e.target.value)}
                    className="neon-input w-full rounded-lg px-3 py-2 text-xs"
                  >
                    <option value="Zone A">Zone A</option>
                    <option value="Zone B">Zone B</option>
                    <option value="Zone C">Zone C</option>
                  </select>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-[#F2FFF8] pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={facCold}
                  onChange={(e) => setFacCold(e.target.checked)}
                  className="accent-[#00FF9C]"
                />
                Cold-Chain Storage Capable (2-8°C)
              </label>
              <button
                type="submit"
                disabled={submitting}
                className="neon-btn-primary w-full py-2 rounded-lg text-xs cursor-pointer disabled:opacity-50"
              >
                {submitting ? 'Registering...' : 'Register Facility'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* User Directory */}
      {users.length > 0 && (
        <div className="neon-panel-static rounded-xl overflow-hidden">
          <div className="p-4 border-b border-[#00D9A6]/15 flex items-center gap-2">
            <Users className="w-4 h-4 text-[#FFD700]" />
            <h3 className="font-display font-bold text-sm text-[#F2FFF8]">
              Authorized Platform Users ({users.length})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-[#00FF9C]/20 bg-[#050D0B]/70 text-[11px] font-semibold text-[#91ADA0] uppercase">
                  <th className="py-3 px-4">Operator</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Facility</th>
                  <th className="py-3 px-4">Role</th>
                  {isAdmin && <th className="py-3 px-4 text-right">Update Role</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#00D9A6]/10">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-[#00FF9C]/[0.04]">
                    <td className="py-3 px-4 font-semibold text-[#F2FFF8]">{u.name}</td>
                    <td className="py-3 px-4 text-xs font-mono-tabular text-[#00D9A6]">{u.email}</td>
                    <td className="py-3 px-4 text-xs text-[#91ADA0]">
                      {u.facility_name ?? 'All Facilities'}
                    </td>
                    <td className="py-3 px-4">
                      <StatusBadge status={u.role} />
                    </td>
                    {isAdmin && (
                      <td className="py-3 px-4 text-right">
                        <select
                          value={u.role}
                          disabled={u.id === currentUser.id}
                          onChange={(e) => onChangeUserRole(u.id, e.target.value as UserRole)}
                          className="neon-input rounded-lg px-2.5 py-1 text-xs disabled:opacity-50"
                        >
                          <option value="Administrator">Administrator</option>
                          <option value="Hospital Manager">Hospital Manager</option>
                          <option value="Inventory Officer">Inventory Officer</option>
                        </select>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
