import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, Eye, EyeOff, KeyRound, Shield } from 'lucide-react';
import type { Facility, UserRole } from '../types.ts';

const DEMO_CREDENTIALS: Array<{
  role: UserRole;
  name: string;
  email: string;
  password: string;
  scope: string;
}> = [
  {
    role: 'Administrator',
    name: 'Dr. Elena Vance',
    email: 'admin@medistock.ai',
    password: 'MediAdmin!2026',
    scope: 'Full network, RBAC, facilities & approvals',
  },
  {
    role: 'Hospital Manager',
    name: 'Marcus Thorne',
    email: 'manager@medistock.ai',
    password: 'MediManager!2026',
    scope: 'Approve transfers, POs & Metro General ops',
  },
  {
    role: 'Inventory Officer',
    name: 'Priya Nair',
    email: 'officer@medistock.ai',
    password: 'MediOfficer!2026',
    scope: 'Manage batches & propose redistributions',
  },
];

export function AuthView({
  facilities,
  canReturn,
  onReturn,
  onLogin,
  onRegister,
}: {
  facilities: Facility[];
  canReturn: boolean;
  onReturn: () => void;
  onLogin: (email: string, password: string) => Promise<void>;
  onRegister: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    facility_id: string | null;
  }) => Promise<void>;
}) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('admin@medistock.ai');
  const [password, setPassword] = useState('MediAdmin!2026');
  const [showPassword, setShowPassword] = useState(false);
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('Inventory Officer');
  const [publicFacilities, setPublicFacilities] = useState<Array<{ id: string; name: string }>>(
    () => facilities.map((f) => ({ id: f.id, name: f.name }))
  );
  const [facilityId, setFacilityId] = useState(facilities[0]?.id ?? 'FAC-01');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (facilities.length > 0) {
      setPublicFacilities(facilities.map((f) => ({ id: f.id, name: f.name })));
      if (!facilities.some((f) => f.id === facilityId)) {
        setFacilityId(facilities[0].id);
      }
      return;
    }

    let active = true;
    fetch('/api/facilities/public')
      .then(async (res) => {
        if (!res.ok) return null;
        const text = await res.text();
        try {
          return JSON.parse(text);
        } catch {
          return null;
        }
      })
      .then((data) => {
        if (!active || !data?.facilities?.length) return;
        setPublicFacilities(data.facilities);
        setFacilityId(data.facilities[0].id);
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [facilities, facilityId]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedEmail = email.trim();
    const trimmedName = name.trim();

    if (mode === 'register') {
      if (trimmedName.length < 2) {
        setErrorMsg('Please enter your full name (at least 2 characters).');
        return;
      }
      if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
        setErrorMsg('Please enter a valid email address (e.g., name@hospital.org).');
        return;
      }
      if (password.length < 6) {
        setErrorMsg('Password must be at least 6 characters.');
        return;
      }
    } else {
      if (!trimmedEmail || !password) {
        setErrorMsg('Please enter both your email address and password.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await onLogin(trimmedEmail, password);
      } else {
        await onRegister({
          name: trimmedName,
          email: trimmedEmail,
          password,
          role,
          facility_id: role === 'Administrator' ? null : facilityId || null,
        });
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const quickDemoLogin = async (cred: (typeof DEMO_CREDENTIALS)[number]) => {
    setMode('login');
    setEmail(cred.email);
    setPassword(cred.password);
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onLogin(cred.email, cred.password);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Demo sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-8 relative z-10">
      <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left: Login / Register Form */}
        <div className="lg:col-span-7 neon-panel-static rounded-2xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-4 mb-6">
              <div>
                <h1 className="font-display text-2xl font-extrabold text-[#00FF9C] neon-glow-text-emerald">
                  MediStock AI
                </h1>
                <p className="text-xs text-[#91ADA0] mt-1">
                  Healthcare Supply Intelligence Command Center
                </p>
              </div>
              {canReturn && (
                <button
                  type="button"
                  onClick={onReturn}
                  className="neon-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
              )}
            </div>

            <div className="flex gap-2 p-1 rounded-lg bg-[#050D0B] border border-[#00D9A6]/20 mb-5">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className={`flex-1 py-2 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  mode === 'login'
                    ? 'bg-[#00FF9C]/20 text-[#00FF9C] border border-[#00FF9C]/40'
                    : 'text-[#91ADA0] hover:text-[#F2FFF8]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setEmail('');
                  setPassword('');
                  setErrorMsg(null);
                }}
                className={`flex-1 py-2 rounded-md text-xs font-semibold transition-all cursor-pointer ${
                  mode === 'register'
                    ? 'bg-[#00FF9C]/20 text-[#00FF9C] border border-[#00FF9C]/40'
                    : 'text-[#91ADA0] hover:text-[#F2FFF8]'
                }`}
              >
                Register Account
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="mb-4 p-3 rounded-lg bg-[#FF4D6D]/15 border border-[#FF4D6D]/50 text-xs font-medium text-[#FF4D6D]"
              >
                {errorMsg}
              </div>
            )}

            <form noValidate onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div>
                  <label className="block text-xs text-[#91ADA0] mb-1">Full Name *</label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Dr. Jordan Patel"
                    className="neon-input w-full rounded-lg px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">Work Email *</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="operator@medistock.ai"
                  className="neon-input w-full rounded-lg px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs text-[#91ADA0] mb-1">
                  Password * {mode === 'register' && '(min 6 characters)'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={mode === 'register' ? 'Enter at least 6 characters' : 'Enter password'}
                    className="neon-input w-full rounded-lg pl-3.5 pr-10 py-2.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#91ADA0] hover:text-[#00FF9C] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {mode === 'register' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#91ADA0] mb-1">Role</label>
                    <select
                      value={role}
                      onChange={(e) => setRole(e.target.value as UserRole)}
                      className="neon-input w-full rounded-lg px-3 py-2.5 text-sm"
                    >
                      <option value="Inventory Officer">Inventory Officer</option>
                      <option value="Hospital Manager">Hospital Manager</option>
                      <option value="Administrator">Administrator</option>
                    </select>
                  </div>

                  {role !== 'Administrator' && (
                    <div>
                      <label className="block text-xs text-[#91ADA0] mb-1">Assigned Facility</label>
                      <select
                        value={facilityId}
                        onChange={(e) => setFacilityId(e.target.value)}
                        className="neon-input w-full rounded-lg px-3 py-2.5 text-sm"
                      >
                        {publicFacilities.map((f) => (
                          <option key={f.id} value={f.id}>
                            {f.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="neon-btn-primary w-full py-2.5 rounded-lg text-sm cursor-pointer disabled:opacity-50"
              >
                {submitting
                  ? 'Authenticating...'
                  : mode === 'login'
                  ? 'Sign In to Command Center'
                  : 'Create Account & Enter'}
              </button>
            </form>
          </div>

          <div className="mt-6 pt-4 border-t border-[#00D9A6]/15 flex items-center gap-2 text-xs text-[#91ADA0]">
            <Shield className="w-4 h-4 text-[#00FF9C] shrink-0" />
            <span>Passwords secured via scrypt key derivation &amp; HMAC session verification.</span>
          </div>
        </div>

        {/* Right: Sample Demo Credentials */}
        <div className="lg:col-span-5 neon-panel-static rounded-2xl p-6 flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <KeyRound className="w-4 h-4 text-[#FFD700]" />
              <h2 className="font-display font-bold text-base text-[#F2FFF8]">
                Sample Demo Credentials
              </h2>
            </div>
            <p className="text-xs text-[#91ADA0] mb-4">
              Select any role below to sign in immediately and verify role-based permissions.
            </p>

            <div className="space-y-3">
              {DEMO_CREDENTIALS.map((cred) => (
                <div
                  key={cred.email}
                  className="p-3.5 rounded-xl bg-[#050D0B]/75 border border-[#00D9A6]/20 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#00FF9C]">{cred.role}</span>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => quickDemoLogin(cred)}
                      className="neon-btn-gold px-2.5 py-1 rounded text-[11px] cursor-pointer"
                    >
                      Quick Sign In
                    </button>
                  </div>
                  <div className="text-xs text-[#F2FFF8]">{cred.name}</div>
                  <div className="text-[11px] font-mono-tabular text-[#00D9A6]">
                    {cred.email} / {cred.password}
                  </div>
                  <div className="text-[11px] text-[#91ADA0]">{cred.scope}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
