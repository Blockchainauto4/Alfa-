import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays,
  Clock,
  FileText,
  Loader2,
  Settings,
  Wallet,
} from 'lucide-react';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LogoMark } from './components/LogoMark';
import { LoginView } from './components/LoginView';
import { ClockPanel } from './components/ClockPanel';
import { CalendarWeekView } from './components/CalendarWeekView';
import { ShiftList } from './components/ShiftList';
import { PaymentsView } from './components/PaymentsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { GeoProofModal, PaymentModal, ShiftModal } from './components/Modals';
import { CoordinatorView } from './components/CoordinatorView';
import { WorkerScheduleCard } from './components/WorkerScheduleCard';
import {
  addWorkLocation,
  clockInShift,
  clockOutShift,
  createManualShift,
  deletePaymentAndRevertShifts,
  deleteShiftRecord,
  fetchUserLocations,
  fetchUserPayments,
  fetchUserShifts,
  getOrCreateUserProfile,
  loadSampleWeekScenario,
  recordPaymentAndReconcile,
  removeWorkLocation,
  toggleBreakShift,
  updateShiftDetails,
  updateUserProfileSettings,
} from './lib/firestoreService';
import type {
  AppMode,
  AppTab,
  GeoPointData,
  Payment,
  PaymentMethod,
  Shift,
  ShiftType,
  UserProfile,
  WorkLocation,
} from './types';

const NAV_ITEMS: Array<{ id: AppTab; label: string; shortLabel: string; icon: typeof Clock }> = [
  { id: 'ponto', label: 'Bater ponto', shortLabel: 'Ponto', icon: Clock },
  { id: 'dias', label: 'Dias trabalhados', shortLabel: 'Dias', icon: CalendarDays },
  { id: 'pagamentos', label: 'Pagamentos', shortLabel: 'Valores', icon: Wallet },
  { id: 'relatorios', label: 'Relatórios', shortLabel: 'Relatórios', icon: FileText },
  { id: 'ajustes', label: 'Configurações', shortLabel: 'Ajustes', icon: Settings },
];

const TAB_TITLES: Record<AppTab, { title: string; subtitle: string }> = {
  ponto: {
    title: 'Ponto e resumo',
    subtitle: 'Registre entrada e saída com GPS e acompanhe seu saldo.',
  },
  dias: {
    title: 'Dias trabalhados',
    subtitle: 'Calendário mensal, dobras e conferência de horários.',
  },
  pagamentos: {
    title: 'Pagamentos e saldo',
    subtitle: 'Separe cada Pix recebido do que ainda falta receber.',
  },
  relatorios: {
    title: 'Relatórios automáticos',
    subtitle: 'Envie resumo pronto para o WhatsApp ou salve em PDF/CSV.',
  },
  ajustes: {
    title: 'Configurações',
    subtitle: 'Dados do trabalhador, supervisor, diárias e locais com GPS.',
  },
};

function Workspace() {
  const { user, authReady, logout } = useAuth();
  const [appMode, setAppMode] = useState<AppMode>(() => {
    try {
      return window.localStorage.getItem('pontoalfa_mode') === 'coordinator'
        ? 'coordinator'
        : 'worker';
    } catch {
      return 'worker';
    }
  });
  const [activeTab, setActiveTab] = useState<AppTab>('ponto');

  const switchMode = useCallback((next: AppMode) => {
    setAppMode(next);
    try {
      window.localStorage.setItem('pontoalfa_mode', next);
    } catch {
      // ignore
    }
  }, []);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [locations, setLocations] = useState<WorkLocation[]>([]);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Modal state
  const [shiftModalOpen, setShiftModalOpen] = useState(false);
  const [editingShift, setEditingShift] = useState<Shift | null>(null);
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [preselectedShiftIds, setPreselectedShiftIds] = useState<string[]>([]);
  const [geoProofShift, setGeoProofShift] = useState<Shift | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const refreshAll = useCallback(async (uid: string, displayName?: string | null) => {
    const [p, s, pay, locs] = await Promise.all([
      getOrCreateUserProfile(uid, displayName),
      fetchUserShifts(uid),
      fetchUserPayments(uid),
      fetchUserLocations(uid),
    ]);
    setProfile(p);
    setShifts(s);
    setPayments(pay);
    setLocations(locs);
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    let mounted = true;
    setLoadingData(true);
    setLoadError(null);
    refreshAll(user.uid, user.displayName)
      .catch((err) => {
        console.error(err);
        if (mounted) {
          setLoadError('Não foi possível carregar seus dados do banco de dados. Tente novamente.');
        }
      })
      .finally(() => {
        if (mounted) setLoadingData(false);
      });
    return () => {
      mounted = false;
    };
  }, [authReady, user, refreshAll]);

  const activeShift = useMemo(() => {
    if (!profile) return null;
    if (profile.activeShiftId) {
      const found = shifts.find((s) => s.id === profile.activeShiftId && s.status !== 'closed');
      if (found) return found;
    }
    return shifts.find((s) => s.status !== 'closed') || null;
  }, [profile, shifts]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#f6f7f9] flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-[#0f2544]" />
      </div>
    );
  }

  if (!user) {
    return <LoginView />;
  }

  if (loadError) {
    return (
      <div className="min-h-screen bg-[#f6f7f9] flex flex-col items-center justify-center gap-4 p-6 text-center">
        <LogoMark />
        <p className="text-sm text-red-700 font-medium max-w-sm">{loadError}</p>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              setLoadingData(true);
              setLoadError(null);
              refreshAll(user.uid, user.displayName)
                .catch((err) => {
                  console.error(err);
                  setLoadError('Ainda não foi possível carregar seus dados.');
                })
                .finally(() => setLoadingData(false));
            }}
            className="h-11 px-5 rounded-xl bg-[#0f2544] text-white text-sm font-semibold hover:bg-[#17345e] cursor-pointer"
          >
            Tentar novamente
          </button>
          <button
            type="button"
            onClick={logout}
            className="h-11 px-5 rounded-xl border border-[#e4e7ec] bg-white text-[#0f172a] text-sm font-semibold hover:bg-[#f6f7f9] cursor-pointer"
          >
            Sair
          </button>
        </div>
      </div>
    );
  }

  if (loadingData || !profile) {
    return (
      <div className="min-h-screen bg-[#f6f7f9] flex flex-col items-center justify-center gap-3 p-6">
        <LogoMark />
        <p className="text-sm text-[#556070] inline-flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-[#0f2544]" />
          Carregando seus registros...
        </p>
      </div>
    );
  }

  const uid = user.uid;

  const handleClockIn = async (params: {
    shiftType: ShiftType;
    siteName: string;
    notes: string;
    geo?: GeoPointData;
  }) => {
    await clockInShift(uid, profile, params);
    await refreshAll(uid, user.displayName);
    showToast(params.geo ? 'Entrada registrada com GPS!' : 'Entrada registrada manualmente.');
  };

  const handleToggleBreak = async (shift: Shift) => {
    await toggleBreakShift(uid, shift);
    await refreshAll(uid, user.displayName);
    showToast(shift.status === 'open' ? 'Intervalo iniciado.' : 'Turno retomado.');
  };

  const handleClockOut = async (
    shift: Shift,
    params: { shiftType: ShiftType; expectedAmount: number; notes: string; geo?: GeoPointData }
  ) => {
    await clockOutShift(uid, shift, params);
    await refreshAll(uid, user.displayName);
    showToast('Saída registrada e turno salvo no histórico!');
  };

  const handleSaveManualShift = async (data: {
    date: string;
    shiftType: ShiftType;
    siteName: string;
    startTime: string;
    endTime: string;
    breakMinutes: number;
    expectedAmount: number;
    paidAmount: number;
    notes: string;
  }) => {
    await createManualShift(uid, data);
    await refreshAll(uid, user.displayName);
    showToast('Dia trabalhado adicionado.');
  };

  const handleEditShift = async (
    shift: Shift,
    data: {
      date: string;
      shiftType: ShiftType;
      siteName: string;
      startTime: string;
      endTime: string;
      breakMinutes: number;
      expectedAmount: number;
      notes: string;
    }
  ) => {
    await updateShiftDetails(uid, shift, data);
    await refreshAll(uid, user.displayName);
    showToast('Registro atualizado.');
  };

  const handleDeleteShift = async (shift: Shift) => {
    await deleteShiftRecord(uid, shift, profile.activeShiftId);
    await refreshAll(uid, user.displayName);
    showToast('Registro excluído.');
  };

  const handleRecordPayment = async (data: {
    amount: number;
    paidDate: string;
    method: PaymentMethod;
    referenceLabel: string;
    notes: string;
    linkedShiftIds: string[];
  }) => {
    await recordPaymentAndReconcile(uid, shifts, data);
    await refreshAll(uid, user.displayName);
    showToast('Pagamento registrado e saldo atualizado!');
  };

  const handleDeletePayment = async (payment: Payment) => {
    await deletePaymentAndRevertShifts(uid, payment, shifts);
    await refreshAll(uid, user.displayName);
    showToast('Pagamento estornado e turnos reabertos.');
  };

  const handleSaveProfile = async (
    updates: Pick<
      UserProfile,
      | 'workerName'
      | 'companyName'
      | 'supervisorName'
      | 'supervisorPhone'
      | 'regularRate'
      | 'sundayRate'
      | 'doubleMultiplier'
    >
  ) => {
    await updateUserProfileSettings(uid, updates);
    await refreshAll(uid, user.displayName);
    showToast('Configurações salvas!');
  };

  const handleAddLocation = async (data: {
    name: string;
    address: string;
    latitude: number;
    longitude: number;
    radiusMeters: number;
  }) => {
    await addWorkLocation(uid, data);
    await refreshAll(uid, user.displayName);
    showToast('Local de trabalho salvo com GPS.');
  };

  const handleRemoveLocation = async (locationId: string) => {
    await removeWorkLocation(uid, locationId);
    await refreshAll(uid, user.displayName);
    showToast('Local removido.');
  };

  const handleLoadSample = async () => {
    await loadSampleWeekScenario(uid);
    await refreshAll(uid, user.displayName);
    showToast('Semana de exemplo carregada!');
  };

  const meta = TAB_TITLES[activeTab];

  return (
    <div className="min-h-screen bg-[#f6f7f9] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-[#0f2544] text-white sticky top-0 h-screen justify-between p-5">
        <div>
          <div className="px-2 pb-5 border-b border-white/10">
            <LogoMark light />
          </div>

          {/* Mode Switcher */}
          <div className="mt-5 grid grid-cols-2 gap-1 p-1 bg-white/10 rounded-xl">
            <button
              type="button"
              onClick={() => switchMode('worker')}
              className={`min-h-[36px] text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                appMode === 'worker'
                  ? 'bg-white text-[#0f2544]'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Trabalhador
            </button>
            <button
              type="button"
              onClick={() => switchMode('coordinator')}
              className={`min-h-[36px] text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                appMode === 'coordinator'
                  ? 'bg-[#F4C430] text-[#0f2544]'
                  : 'text-white/75 hover:text-white'
              }`}
            >
              Coordenador
            </button>
          </div>

          {appMode === 'worker' ? (
            <nav className="mt-5 space-y-1" aria-label="Navegação principal">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`w-full min-h-[44px] px-3 rounded-xl text-sm font-semibold flex items-center gap-3 transition-colors cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-white/14 text-white'
                        : 'text-white/75 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          ) : (
            <div className="mt-6 px-2 space-y-2 text-xs text-white/75 leading-relaxed">
              <p className="font-semibold text-white">Painel do Coordenador</p>
              <p>
                Gerencie a grade programativa semanal, escale duplas e dobras e valide entrada e fechamento de turno com QR Code pelo celular.
              </p>
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-white/10 px-2">
          <p className="text-sm font-semibold text-white truncate">{profile.workerName}</p>
          <p className="text-xs text-white/65 truncate mt-0.5">
            {profile.companyName || user.email}
          </p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact Mobile Header (52px) */}
        <header className="no-print lg:hidden sticky top-0 z-30 h-[52px] bg-white/95 backdrop-blur-md border-b border-[#e4e7ec] px-3.5 flex items-center justify-between gap-2">
          <LogoMark />
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => switchMode(appMode === 'worker' ? 'coordinator' : 'worker')}
              className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap ${
                appMode === 'coordinator'
                  ? 'bg-[#0f2544] border-[#0f2544] text-white'
                  : 'bg-[#f6f7f9] border-[#e4e7ec] text-[#0f2544]'
              }`}
            >
              {appMode === 'coordinator' ? 'Ver Ponto' : 'Coordenador'}
            </button>
            {appMode === 'worker' && (
              <button
                type="button"
                onClick={() => setActiveTab('ajustes')}
                aria-label="Configurações"
                className={`min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center cursor-pointer ${
                  activeTab === 'ajustes'
                    ? 'bg-[#0f2544] text-white'
                    : 'text-[#556070] hover:bg-[#f6f7f9]'
                }`}
              >
                <Settings className="w-4 h-4" />
              </button>
            )}
          </div>
        </header>

        {/* Desktop Contextual Top Header */}
        <header className="no-print hidden lg:flex items-center justify-between gap-8 px-8 h-[72px] bg-white border-b border-[#e4e7ec] sticky top-0 z-20">
          <div className="min-w-0">
            <h1 className="font-display text-xl font-extrabold text-[#0f172a] tracking-tight truncate">
              {appMode === 'coordinator' ? 'Gestão de Coordenadores' : meta.title}
            </h1>
            <p className="text-xs text-[#556070] truncate">
              {appMode === 'coordinator'
                ? 'Grade programativa, duplas, dobras e validação de entrada e fechamento via QR Code.'
                : meta.subtitle}
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {appMode === 'worker' && (
              <button
                type="button"
                onClick={() => {
                  setEditingShift(null);
                  setShiftModalOpen(true);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#0f2544] text-white text-xs font-bold hover:bg-[#17345e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Lançar dia manual
              </button>
            )}
          </div>
        </header>

        <main className={`flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-5 lg:py-7 ${appMode === 'worker' ? 'pb-24' : 'pb-10'}`}>
          {toast && (
            <div className="no-print mb-4 px-4 py-3 rounded-xl bg-[#0f2544] text-white text-xs font-semibold">
              {toast}
            </div>
          )}

          {appMode === 'coordinator' ? (
            <CoordinatorView uid={uid} profile={profile} onShowToast={showToast} />
          ) : (
            <>
              {activeTab === 'ponto' && (
                <div className="space-y-6">
                  <ClockPanel
                    profile={profile}
                    shifts={shifts}
                    activeShift={activeShift}
                    locations={locations}
                    onClockIn={handleClockIn}
                    onToggleBreak={handleToggleBreak}
                    onClockOut={handleClockOut}
                    onOpenManualShift={() => {
                      setEditingShift(null);
                      setShiftModalOpen(true);
                    }}
                    onOpenPayment={(ids = []) => {
                      setPreselectedShiftIds(ids);
                      setPaymentModalOpen(true);
                    }}
                    onOpenGeoProof={(shift) => setGeoProofShift(shift)}
                    onLoadSample={handleLoadSample}
                    loadingData={loadingData}
                  />
                  <WorkerScheduleCard
                    uid={uid}
                    workerName={profile.workerName}
                    onShowToast={showToast}
                  />
                </div>
              )}

          {activeTab === 'dias' && (
            <div className="space-y-6">
              <CalendarWeekView
                shifts={shifts}
                onSelectDate={(shift) => {
                  setEditingShift(shift);
                  setShiftModalOpen(true);
                }}
              />
              <ShiftList
                shifts={shifts}
                onAddManual={() => {
                  setEditingShift(null);
                  setShiftModalOpen(true);
                }}
                onEdit={(shift) => {
                  setEditingShift(shift);
                  setShiftModalOpen(true);
                }}
                onDelete={handleDeleteShift}
                onOpenGeoProof={(shift) => setGeoProofShift(shift)}
                onPayShift={(shiftId) => {
                  setPreselectedShiftIds([shiftId]);
                  setPaymentModalOpen(true);
                }}
              />
            </div>
          )}

          {activeTab === 'pagamentos' && (
            <PaymentsView
              shifts={shifts}
              payments={payments}
              onOpenNewPayment={(ids = []) => {
                setPreselectedShiftIds(ids);
                setPaymentModalOpen(true);
              }}
              onDeletePayment={handleDeletePayment}
            />
          )}

          {activeTab === 'relatorios' && (
            <ReportsView profile={profile} shifts={shifts} payments={payments} />
          )}

          {activeTab === 'ajustes' && (
            <SettingsView
              profile={profile}
              locations={locations}
              userEmail={user.email || ''}
              onSaveProfile={handleSaveProfile}
              onAddLocation={handleAddLocation}
              onRemoveLocation={handleRemoveLocation}
              onLoadSample={handleLoadSample}
              onLogout={logout}
            />
          )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (4 core thumb tabs — <= 64px height) */}
      {appMode === 'worker' && (
        <nav
          aria-label="Menu inferior"
          className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#e4e7ec] grid grid-cols-4 h-16 pb-safe"
        >
          {NAV_ITEMS.slice(0, 4).map(({ id, shortLabel, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold cursor-pointer transition-colors ${
                  active ? 'text-[#0f2544]' : 'text-[#64748b]'
                }`}
              >
                <Icon className={`w-5 h-5 ${active ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                <span>{shortLabel}</span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Modals */}
      {shiftModalOpen && (
        <ShiftModal
          profile={profile}
          locations={locations}
          editingShift={editingShift}
          onClose={() => {
            setShiftModalOpen(false);
            setEditingShift(null);
          }}
          onSaveNew={handleSaveManualShift}
          onSaveEdit={handleEditShift}
        />
      )}

      {paymentModalOpen && (
        <PaymentModal
          shifts={shifts}
          preselectedShiftIds={preselectedShiftIds}
          onClose={() => {
            setPaymentModalOpen(false);
            setPreselectedShiftIds([]);
          }}
          onSave={handleRecordPayment}
        />
      )}

      {geoProofShift && (
        <GeoProofModal
          shift={geoProofShift}
          locations={locations}
          onClose={() => setGeoProofShift(null)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <Workspace />
      </AuthProvider>
    </ErrorBoundary>
  );
}
