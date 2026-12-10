import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRightLeft,
  Bot,
  Clock,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  ShoppingCart,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { NeonParticles } from './components/NeonParticles.tsx';
import { NeonLoadingScreen, StatusBadge } from './components/NeonUI.tsx';
import { DashboardView, type NavTab } from './views/DashboardView.tsx';
import { InventoryView } from './views/InventoryView.tsx';
import { ForecastingView } from './views/ForecastingView.tsx';
import { ExpiryView } from './views/ExpiryView.tsx';
import { RedistributionView } from './views/RedistributionView.tsx';
import { ProcurementView } from './views/ProcurementView.tsx';
import { AiAssistantView } from './views/AiAssistantView.tsx';
import { ReportsView } from './views/ReportsView.tsx';
import { AccessManagementView } from './views/AccessManagementView.tsx';
import { AuthView } from './views/AuthView.tsx';
import { parseJsonResponse } from './utils/api.ts';
import type {
  DashboardSummary,
  ExpiryIntelligenceItem,
  Facility,
  MedicineBatch,
  ProcurementRecommendation,
  PurchaseOrder,
  RedistributionRecommendation,
  RedistributionRequest,
  StockoutForecast,
  UserProfile,
  UserRole,
} from './types.ts';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Command Center', icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory', icon: Package },
  { id: 'forecasting', label: 'AI Stockout Forecast', icon: TrendingUp },
  { id: 'expiry', label: 'Expiry Intelligence', icon: Clock },
  { id: 'redistribution', label: 'Smart Redistribution', icon: ArrowRightLeft },
  { id: 'procurement', label: 'Procurement', icon: ShoppingCart },
  { id: 'ai-assistant', label: 'AI Decision Assistant', icon: Bot },
  { id: 'reports', label: 'Reports & Export', icon: FileBarChart2 },
  { id: 'access', label: 'Facilities & Users', icon: Users },
];

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [booting, setBooting] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Domain Data State
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [medicines, setMedicines] = useState<MedicineBatch[]>([]);
  const [forecasts, setForecasts] = useState<StockoutForecast[]>([]);
  const [expiryItems, setExpiryItems] = useState<ExpiryIntelligenceItem[]>([]);
  const [redistRecommendations, setRedistRecommendations] = useState<RedistributionRecommendation[]>([]);
  const [redistRequests, setRedistRequests] = useState<RedistributionRequest[]>([]);
  const [procRecommendations, setProcRecommendations] = useState<ProcurementRecommendation[]>([]);
  const [purchaseOrders, setPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);

  const loadAllWorkspaceData = useCallback(async (authToken: string, userRole: UserRole) => {
    const headers = { Authorization: `Bearer ${authToken}` };

    const [dashRes, medRes, fcRes, expRes, redRes, procRes, facRes] = await Promise.all([
      fetch('/api/dashboard', { headers }),
      fetch('/api/medicines', { headers }),
      fetch('/api/forecasts', { headers }),
      fetch('/api/expiry', { headers }),
      fetch('/api/redistributions', { headers }),
      fetch('/api/procurement', { headers }),
      fetch('/api/facilities', { headers }),
    ]);

    const [dashJson, medJson, fcJson, expJson, redJson, procJson, facJson] = await Promise.all([
      parseJsonResponse<DashboardSummary>(dashRes, 'Failed to load dashboard.'),
      parseJsonResponse<{ medicines?: MedicineBatch[] }>(medRes, 'Failed to load inventory.'),
      parseJsonResponse<{ forecasts?: StockoutForecast[] }>(fcRes, 'Failed to load forecasts.'),
      parseJsonResponse<{ items?: ExpiryIntelligenceItem[] }>(expRes, 'Failed to load expiry data.'),
      parseJsonResponse<{
        recommendations?: RedistributionRecommendation[];
        requests?: RedistributionRequest[];
      }>(redRes, 'Failed to load redistributions.'),
      parseJsonResponse<{
        recommendations?: ProcurementRecommendation[];
        orders?: PurchaseOrder[];
      }>(procRes, 'Failed to load procurement.'),
      parseJsonResponse<{ facilities?: Facility[] }>(facRes, 'Failed to load facilities.'),
    ]);

    setSummary(dashJson);
    setMedicines(medJson.medicines ?? []);
    setForecasts(fcJson.forecasts ?? []);
    setExpiryItems(expJson.items ?? []);
    setRedistRecommendations(redJson.recommendations ?? []);
    setRedistRequests(redJson.requests ?? []);
    setProcRecommendations(procJson.recommendations ?? []);
    setPurchaseOrders(procJson.orders ?? []);
    setFacilities(facJson.facilities ?? []);

    if (userRole === 'Administrator' || userRole === 'Hospital Manager') {
      const usrRes = await fetch('/api/users', { headers });
      if (usrRes.ok) {
        const usrJson = await parseJsonResponse<{ users?: UserProfile[] }>(usrRes);
        setUsers(usrJson.users ?? []);
      }
    } else {
      setUsers([]);
    }
  }, []);

  // Initialize authenticated demo session automatically on boot
  useEffect(() => {
    let active = true;
    async function init() {
      try {
        const res = await fetch('/api/auth/demo-session', { method: 'POST' });
        const data = await parseJsonResponse<{ token: string; user: UserProfile }>(
          res,
          'Unable to start demo session.'
        );
        if (!active) return;
        setToken(data.token);
        setCurrentUser(data.user);
        await loadAllWorkspaceData(data.token, data.user.role);
      } catch (err: unknown) {
        if (active) {
          setGlobalError(err instanceof Error ? err.message : 'Initialization error.');
          setShowAuthScreen(true);
        }
      } finally {
        if (active) setBooting(false);
      }
    }
    init();
    return () => {
      active = false;
    };
  }, [loadAllWorkspaceData]);

  const refreshAll = useCallback(async () => {
    if (!token || !currentUser) return;
    await loadAllWorkspaceData(token, currentUser.role);
  }, [token, currentUser, loadAllWorkspaceData]);

  const handleLogin = async (email: string, password: string) => {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const data = await parseJsonResponse<{ token: string; user: UserProfile }>(
      res,
      'Sign in failed.'
    );
    setToken(data.token);
    setCurrentUser(data.user);
    await loadAllWorkspaceData(data.token, data.user.role);
    setShowAuthScreen(false);
    setActiveTab('dashboard');
    setStatusNotice(`Signed in as ${data.user.name} (${data.user.role}).`);
  };

  const handleRegister = async (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    facility_id: string | null;
  }) => {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await parseJsonResponse<{ token: string; user: UserProfile }>(
      res,
      'Registration failed.'
    );
    setToken(data.token);
    setCurrentUser(data.user);
    await loadAllWorkspaceData(data.token, data.user.role);
    setShowAuthScreen(false);
    setActiveTab('dashboard');
    setStatusNotice(`Account registered! Signed in as ${data.user.name} (${data.user.role}).`);
  };

  const authedFetch = async (url: string, init: RequestInit) => {
    if (!token) throw new Error('Not authenticated.');
    const res = await fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...(init.headers ?? {}),
      },
    });
    return parseJsonResponse(res, 'Operation failed.');
  };

  if (booting) {
    return <NeonLoadingScreen />;
  }

  if (showAuthScreen || !token || !currentUser) {
    return (
      <div className="min-h-screen bg-[#050D0B] text-[#F2FFF8] relative">
        <NeonParticles />
        <AuthView
          facilities={facilities}
          canReturn={Boolean(token && currentUser)}
          onReturn={() => setShowAuthScreen(false)}
          onLogin={handleLogin}
          onRegister={handleRegister}
        />
      </div>
    );
  }

  const activeNavLabel = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Command Center';

  return (
    <div className="min-h-screen bg-[#050D0B] text-[#F2FFF8] relative flex">
      <NeonParticles />

      {/* Mobile Drawer Backdrop */}
      {mobileMenuOpen && (
        <div
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-30 bg-[#050D0B]/75 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-40 h-screen w-64 shrink-0 bg-[#091712]/95 border-r border-[#00FF9C]/20 backdrop-blur-xl flex flex-col justify-between transition-transform duration-200 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-5">
          <div className="flex items-center justify-between mb-7">
            <div className="flex items-center gap-2.5">
              <div
                className="w-9 h-9 rounded-lg bg-[#0D241D] border border-[#00FF9C]/50 flex items-center justify-center font-display font-extrabold text-sm text-[#00FF9C]"
                style={{ boxShadow: '0 0 18px -3px rgba(0, 255, 156, 0.5)' }}
              >
                MS
              </div>
              <div>
                <div className="font-display font-extrabold text-base tracking-tight text-[#F2FFF8] whitespace-nowrap">
                  MediStock AI
                </div>
                <div className="text-[11px] text-[#00D9A6]">Supply Intelligence</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 text-[#91ADA0] hover:text-[#F2FFF8]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'neon-sidebar-active'
                      : 'text-[#91ADA0] hover:text-[#F2FFF8] hover:bg-[#0D241D]/60 border border-transparent'
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#00FF9C]' : 'text-[#91ADA0]'
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Operator Footer */}
        <div className="p-4 border-t border-[#00D9A6]/15 space-y-3">
          <div className="p-3 rounded-xl bg-[#050D0B]/70 border border-[#00D9A6]/18">
            <div className="text-xs font-semibold text-[#F2FFF8] truncate">{currentUser.name}</div>
            <div className="mt-1.5 flex items-center justify-between gap-2">
              <StatusBadge status={currentUser.role} />
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAuthScreen(true)}
            className="neon-btn-secondary w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg text-xs cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 text-[#FFD700]" />
            Switch Account / Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Bar Contract */}
        <header className="sticky top-0 z-20 bg-[#050D0B]/85 backdrop-blur-md border-b border-[#00FF9C]/15 px-4 sm:px-7 py-3.5 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg bg-[#0D241D] border border-[#00FF9C]/30 text-[#00FF9C]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="text-sm font-display font-bold text-[#F2FFF8] truncate">
              <span className="text-[#91ADA0] font-medium">MediStock AI / </span>
              <span>{activeNavLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ai-assistant')}
              className="neon-btn-primary px-4 py-2 rounded-lg text-xs whitespace-nowrap shrink-0 cursor-pointer"
            >
              AI Briefing
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-7 max-w-[1440px] w-full mx-auto">
          {statusNotice && (
            <div className="mb-5 p-3.5 rounded-xl bg-[#00FF9C]/12 border border-[#00FF9C]/45 text-xs text-[#00FF9C] flex items-center justify-between">
              <span>{statusNotice}</span>
              <button
                type="button"
                onClick={() => setStatusNotice(null)}
                className="underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {globalError && (
            <div className="mb-5 p-3.5 rounded-xl bg-[#FF4D6D]/15 border border-[#FF4D6D]/45 text-xs text-[#FF4D6D] flex items-center justify-between">
              <span>{globalError}</span>
              <button
                type="button"
                onClick={() => setGlobalError(null)}
                className="underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {activeTab === 'dashboard' && summary && (
                <DashboardView summary={summary} onNavigate={setActiveTab} />
              )}

              {activeTab === 'inventory' && (
                <InventoryView
                  medicines={medicines}
                  facilities={facilities}
                  role={currentUser.role}
                  onCreate={async (payload) => {
                    await authedFetch('/api/medicines', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                    await refreshAll();
                  }}
                  onUpdate={async (id, payload) => {
                    await authedFetch(`/api/medicines/${id}`, {
                      method: 'PUT',
                      body: JSON.stringify(payload),
                    });
                    await refreshAll();
                  }}
                  onDelete={async (id) => {
                    await authedFetch(`/api/medicines/${id}`, { method: 'DELETE' });
                    await refreshAll();
                  }}
                />
              )}

              {activeTab === 'forecasting' && <ForecastingView forecasts={forecasts} />}

              {activeTab === 'expiry' && <ExpiryView items={expiryItems} />}

              {activeTab === 'redistribution' && (
                <RedistributionView
                  recommendations={redistRecommendations}
                  requests={redistRequests}
                  role={currentUser.role}
                  onCreateProposal={async (rec, qty) => {
                    await authedFetch('/api/redistributions', {
                      method: 'POST',
                      body: JSON.stringify({
                        donor_medicine_id: rec.donor_medicine_id,
                        receiver_medicine_id: rec.receiver_medicine_id,
                        quantity: qty,
                        transport_hours: rec.transport_hours,
                        rationale: rec.explanation,
                      }),
                    });
                    await refreshAll();
                  }}
                  onUpdateStatus={async (id, status) => {
                    await authedFetch(`/api/redistributions/${id}/status`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status }),
                    });
                    await refreshAll();
                  }}
                />
              )}

              {activeTab === 'procurement' && (
                <ProcurementView
                  recommendations={procRecommendations}
                  orders={purchaseOrders}
                  role={currentUser.role}
                  onCreateOrder={async (medicineId, quantity) => {
                    await authedFetch('/api/procurement', {
                      method: 'POST',
                      body: JSON.stringify({
                        medicine_id: medicineId,
                        ordered_quantity: quantity,
                      }),
                    });
                    await refreshAll();
                  }}
                  onUpdateOrderStatus={async (orderId, status) => {
                    await authedFetch(`/api/procurement/${orderId}/status`, {
                      method: 'PATCH',
                      body: JSON.stringify({ status }),
                    });
                    await refreshAll();
                  }}
                />
              )}

              {activeTab === 'ai-assistant' && <AiAssistantView token={token} />}

              {activeTab === 'reports' && (
                <ReportsView
                  medicines={medicines}
                  forecasts={forecasts}
                  expiryItems={expiryItems}
                  redistributions={redistRequests}
                  procurement={procRecommendations}
                />
              )}

              {activeTab === 'access' && (
                <AccessManagementView
                  currentUser={currentUser}
                  facilities={facilities}
                  users={users}
                  onCreateFacility={async (payload) => {
                    await authedFetch('/api/facilities', {
                      method: 'POST',
                      body: JSON.stringify(payload),
                    });
                    await refreshAll();
                  }}
                  onChangeUserRole={async (userId, role) => {
                    await authedFetch(`/api/users/${userId}/role`, {
                      method: 'PATCH',
                      body: JSON.stringify({ role }),
                    });
                    await refreshAll();
                  }}
                  onSwitchToAuth={() => setShowAuthScreen(true)}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
