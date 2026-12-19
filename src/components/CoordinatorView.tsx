import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Pencil,
  Plus,
  QrCode,
  ScanLine,
  Trash2,
  Users,
} from 'lucide-react';
import {
  addRosterWorker,
  createScheduleSlot,
  createWorkspace,
  deleteRosterWorker,
  deleteScheduleSlot,
  fetchCoordinatorWorkspaces,
  fetchRoster,
  fetchScheduleSlots,
  loadSampleCoordinatorGrade,
  updateScheduleSlot,
  verifySlotQrCode,
} from '../lib/coordinatorService';
import {
  buildWhatsAppHref,
  formatBRL,
  formatDateShortBR,
  formatTimeFromIso,
  getWeekdayShort,
  toLocalDateKey,
} from '../lib/format';
import { getGoogleMapsUrl } from '../lib/geo';
import {
  SHIFT_TYPE_LABELS,
  SLOT_STATUS_LABELS,
  type RosterWorker,
  type ScheduleSlot,
  type ShiftType,
  type SlotStatus,
  type UserProfile,
  type Workspace,
} from '../types';
import { QrCodeDisplayModal, QrScannerModal } from './QrComponents';
import { ScheduleSlotModal } from './ScheduleSlotModal';

type CoordSubTab = 'grade' | 'equipe' | 'verificacoes';

function getMondayOfWeek(ref: Date): Date {
  const d = new Date(ref);
  d.setHours(12, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

export function CoordinatorView({
  uid,
  profile,
  onShowToast,
}: {
  uid: string;
  profile: UserProfile;
  onShowToast: (msg: string) => void;
}) {
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspace, setActiveWorkspace] = useState<Workspace | null>(null);
  const [roster, setRoster] = useState<RosterWorker[]>([]);
  const [slots, setSlots] = useState<ScheduleSlot[]>([]);
  const [loading, setLoading] = useState(true);
  const [subTab, setSubTab] = useState<CoordSubTab>('grade');

  // Create workspace form
  const [wsName, setWsName] = useState(profile.companyName || 'Alfa Cooperativa');
  const [wsUnit, setWsUnit] = useState('Unidade Centro');
  const [wsRegRate, setWsRegRate] = useState(String(profile.regularRate || 150));
  const [wsSunRate, setWsSunRate] = useState(String(profile.sundayRate || 220));
  const [creatingWs, setCreatingWs] = useState(false);

  // Roster add form
  const [newWorkerName, setNewWorkerName] = useState('');
  const [newWorkerRole, setNewWorkerRole] = useState('');
  const [newWorkerPhone, setNewWorkerPhone] = useState('');
  const [newWorkerRate, setNewWorkerRate] = useState(String(profile.regularRate || 150));

  // Week grid state
  const [weekStart, setWeekStart] = useState(() => getMondayOfWeek(new Date()));
  const [slotModalOpen, setSlotModalOpen] = useState(false);
  const [editingSlot, setEditingSlot] = useState<ScheduleSlot | null>(null);
  const [slotInitialDate, setSlotInitialDate] = useState<string | undefined>();

  // QR modals
  const [qrDisplay, setQrDisplay] = useState<{ slot: ScheduleSlot; mode: 'IN' | 'OUT' } | null>(null);
  const [scannerOpen, setScannerOpen] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [loadingSample, setLoadingSample] = useState(false);

  const loadWorkspaceData = useCallback(
    async (wsId: string) => {
      const [r, s] = await Promise.all([fetchRoster(uid, wsId), fetchScheduleSlots(wsId)]);
      setRoster(r);
      setSlots(s);
    },
    [uid]
  );

  const init = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchCoordinatorWorkspaces(uid);
      setWorkspaces(list);
      if (list.length > 0) {
        setActiveWorkspace(list[0]);
        await loadWorkspaceData(list[0].id);
      }
    } finally {
      setLoading(false);
    }
  }, [uid, loadWorkspaceData]);

  useEffect(() => {
    void init();
  }, [init]);

  const weekDays = useMemo(() => {
    const out: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(d.getDate() + i);
      out.push(toLocalDateKey(d));
    }
    return out;
  }, [weekStart]);

  const slotsByDate = useMemo(() => {
    const map = new Map<string, ScheduleSlot[]>();
    for (const s of slots) {
      const list = map.get(s.date) || [];
      list.push(s);
      map.set(s.date, list);
    }
    return map;
  }, [slots]);

  const weekStats = useMemo(() => {
    const weekSlots = slots.filter((s) => weekDays.includes(s.date));
    const pairCount = weekSlots.filter((s) => s.isPairShift).length;
    const doubleCount = weekSlots.filter((s) => s.shiftType === 'dobra').length;
    const verifiedCount = weekSlots.filter((s) => s.status === 'em_turno' || s.status === 'concluido').length;
    const closedCount = weekSlots.filter((s) => s.status === 'concluido').length;
    return {
      total: weekSlots.length,
      pairCount,
      doubleCount,
      verifiedCount,
      closedCount,
      weekSlots,
    };
  }, [slots, weekDays]);

  const scheduleWhatsAppHref = useMemo(() => {
    if (!activeWorkspace) return '#';
    const lines = [
      `*Grade Programativa — ${activeWorkspace.name}${activeWorkspace.unitName ? ` (${activeWorkspace.unitName})` : ''}*`,
      `Semana: ${formatDateShortBR(weekDays[0])} a ${formatDateShortBR(weekDays[6])}`,
      `Código da equipe: ${activeWorkspace.id}`,
      '',
    ];
    for (const dk of weekDays) {
      const ds = slotsByDate.get(dk) || [];
      if (ds.length === 0) continue;
      lines.push(`*${getWeekdayShort(dk)} ${formatDateShortBR(dk)}:*`);
      for (const s of ds) {
        const tag = s.isPairShift ? 'Dupla' : 'Solo';
        lines.push(
          `• ${s.startTime}–${s.endTime} · ${s.workerNames.join(' + ')} (${tag}, ${SHIFT_TYPE_LABELS[s.shiftType]}) — ${SLOT_STATUS_LABELS[s.status]}`
        );
      }
      lines.push('');
    }
    return buildWhatsAppHref('', lines.join('\n'));
  }, [activeWorkspace, weekDays, slotsByDate]);

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingWs(true);
    try {
      const ws = await createWorkspace(uid, profile.workerName || 'Coordenador', {
        name: wsName,
        unitName: wsUnit,
        defaultRegularRate: Number(wsRegRate) || 150,
        defaultSundayRate: Number(wsSunRate) || 220,
        defaultDoubleMultiplier: profile.doubleMultiplier || 2,
      });
      setWorkspaces((prev) => [ws, ...prev]);
      setActiveWorkspace(ws);
      await loadWorkspaceData(ws.id);
      onShowToast(`Unidade criada! Código da equipe: ${ws.id}`);
    } finally {
      setCreatingWs(false);
    }
  };

  const handleSaveSlot = async (data: {
    date: string;
    startTime: string;
    endTime: string;
    siteName: string;
    shiftType: ShiftType;
    workerNames: string[];
    workerIds: string[];
    isPairShift: boolean;
    expectedAmount: number;
    status: SlotStatus;
    notes: string;
  }) => {
    if (!activeWorkspace) return;
    if (editingSlot) {
      await updateScheduleSlot(activeWorkspace.id, editingSlot.id, data);
      onShowToast('Horário atualizado na grade.');
    } else {
      await createScheduleSlot(uid, activeWorkspace.id, data);
      onShowToast('Horário adicionado com QR Codes gerados!');
    }
    await loadWorkspaceData(activeWorkspace.id);
  };

  const handleDeleteSlot = async (slot: ScheduleSlot) => {
    if (!activeWorkspace) return;
    await deleteScheduleSlot(activeWorkspace.id, slot.id);
    await loadWorkspaceData(activeWorkspace.id);
    onShowToast('Horário removido da grade.');
  };

  const handleAddWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWorkspace || !newWorkerName.trim()) return;
    await addRosterWorker(uid, activeWorkspace.id, {
      name: newWorkerName,
      role: newWorkerRole,
      phone: newWorkerPhone,
      defaultRate: Number(newWorkerRate) || activeWorkspace.defaultRegularRate,
    });
    setNewWorkerName('');
    setNewWorkerRole('');
    setNewWorkerPhone('');
    await loadWorkspaceData(activeWorkspace.id);
    onShowToast('Trabalhador adicionado à equipe.');
  };

  const handleDeleteWorker = async (workerId: string) => {
    if (!activeWorkspace) return;
    await deleteRosterWorker(activeWorkspace.id, workerId);
    await loadWorkspaceData(activeWorkspace.id);
    onShowToast('Trabalhador removido.');
  };

  const handleScanCode = async (rawPayload: string) => {
    if (!activeWorkspace) return { ok: false, message: 'Nenhuma unidade ativa.' };
    const result = await verifySlotQrCode({
      uid,
      workspaceId: activeWorkspace.id,
      slots,
      rawPayload,
      captureGps: true,
    });
    if (result.ok) {
      await loadWorkspaceData(activeWorkspace.id);
      onShowToast(result.message);
    }
    return { ok: result.ok, message: result.message };
  };

  const handleCopyCode = async () => {
    if (!activeWorkspace) return;
    try {
      await navigator.clipboard.writeText(activeWorkspace.id);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleLoadSampleGrade = async () => {
    if (!activeWorkspace) return;
    setLoadingSample(true);
    try {
      await loadSampleCoordinatorGrade(uid, activeWorkspace.id);
      await loadWorkspaceData(activeWorkspace.id);
      onShowToast('Grade exemplo criada com duplas, dobra e domingo!');
    } finally {
      setLoadingSample(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex flex-col items-center justify-center gap-2 text-sm text-[#556070]">
        <Loader2 className="w-5 h-5 animate-spin text-[#0f2544]" />
        Carregando painel do coordenador...
      </div>
    );
  }

  if (!activeWorkspace) {
    return (
      <div className="max-w-xl mx-auto bg-white border border-[#e4e7ec] rounded-2xl p-6 sm:p-8 space-y-5">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-[#0f172a]">
            Ativar modo Coordenador
          </h2>
          <p className="text-sm text-[#556070] mt-1 leading-relaxed">
            Crie sua cooperativa ou unidade para montar a grade programativa, escalar duplas e dobras e validar entrada e fechamento de turno com QR Code pelo celular.
          </p>
        </div>

        <form onSubmit={handleCreateWorkspace} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                Nome da cooperativa / empresa
              </label>
              <input
                type="text"
                required
                value={wsName}
                onChange={(e) => setWsName(e.target.value)}
                maxLength={100}
                className="w-full h-11 px-3.5 rounded-xl border border-[#e4e7ec] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                Unidade / local
              </label>
              <input
                type="text"
                value={wsUnit}
                onChange={(e) => setWsUnit(e.target.value)}
                maxLength={100}
                placeholder="Ex: Unidade Centro"
                className="w-full h-11 px-3.5 rounded-xl border border-[#e4e7ec] text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                Diária normal padrão (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={wsRegRate}
                onChange={(e) => setWsRegRate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#e4e7ec] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                Domingo / feriado (R$)
              </label>
              <input
                type="number"
                step="0.01"
                value={wsSunRate}
                onChange={(e) => setWsSunRate(e.target.value)}
                className="w-full h-11 px-3.5 rounded-xl border border-[#e4e7ec] text-sm font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={creatingWs}
            className="w-full min-h-[50px] rounded-xl bg-[#0f2544] text-white text-sm font-bold hover:bg-[#17345e] cursor-pointer disabled:opacity-60"
          >
            {creatingWs ? 'Criando unidade...' : 'Criar unidade e abrir grade programativa'}
          </button>
        </form>
      </div>
    );
  }

  const todayKey = toLocalDateKey();

  return (
    <div className="space-y-6">
      {/* Top Coordinator Action Header */}
      <section className="bg-white border border-[#e4e7ec] rounded-2xl p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#556070]">
            <span>Coordenador</span>
            <span aria-hidden="true">·</span>
            {workspaces.length > 1 ? (
              <select
                value={activeWorkspace.id}
                onChange={async (e) => {
                  const found = workspaces.find((w) => w.id === e.target.value);
                  if (found) {
                    setActiveWorkspace(found);
                    await loadWorkspaceData(found.id);
                  }
                }}
                className="font-semibold text-[#0f2544] bg-transparent cursor-pointer"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name} {w.unitName ? `— ${w.unitName}` : ''}
                  </option>
                ))}
              </select>
            ) : (
              <span>
                {activeWorkspace.name}
                {activeWorkspace.unitName ? ` · ${activeWorkspace.unitName}` : ''}
              </span>
            )}
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#0f172a] mt-1">
            Grade programativa e validação QR
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-[#556070]">
            <span>Código da equipe:</span>
            <span className="font-mono font-bold text-[#0f2544]">{activeWorkspace.id}</span>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1 font-semibold text-[#0f2544] hover:underline cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5 text-[#15803d]" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCode ? 'Copiado' : 'Copiar'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setScannerOpen(true)}
            className="min-h-[46px] px-4 rounded-xl bg-[#15803d] text-white text-xs font-bold hover:bg-[#166534] inline-flex items-center gap-2 cursor-pointer whitespace-nowrap"
          >
            <ScanLine className="w-4 h-4" />
            Ler QR Code
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingSlot(null);
              setSlotInitialDate(todayKey);
              setSlotModalOpen(true);
            }}
            className="min-h-[46px] px-4 rounded-xl bg-[#0f2544] text-white text-xs font-bold hover:bg-[#17345e] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Novo horário
          </button>
          <a
            href={scheduleWhatsAppHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[46px] px-3.5 rounded-xl border border-[#e4e7ec] text-[#0f172a] text-xs font-semibold hover:bg-[#f6f7f9] inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 text-[#15803d]" />
            Enviar grade
          </a>
        </div>
      </section>

      {/* Coordinator Sub-Navigation */}
      <div className="flex items-center gap-1 p-1 bg-white border border-[#e4e7ec] rounded-xl w-fit max-w-full overflow-x-auto">
        {(
          [
            ['grade', 'Grade semanal'],
            ['equipe', `Equipe (${roster.length})`],
            ['verificacoes', 'Verificações QR'],
          ] as Array<[CoordSubTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`min-h-[38px] px-4 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              subTab === key
                ? 'bg-[#0f2544] text-white'
                : 'text-[#556070] hover:text-[#0f172a]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Sub-tab 1: Grade Programativa */}
      {subTab === 'grade' && (
        <div className="space-y-5">
          {/* Week KPI Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="bg-white border border-[#e4e7ec] rounded-2xl p-4">
              <p className="text-xs font-medium text-[#556070]">Turnos na semana</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#0f172a] mt-1">
                {weekStats.total}
              </p>
            </div>
            <div className="bg-white border border-[#e4e7ec] rounded-2xl p-4">
              <p className="text-xs font-medium text-[#556070]">Duplas alocadas</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#0f2544] mt-1">
                {weekStats.pairCount}
              </p>
            </div>
            <div className="bg-white border border-[#e4e7ec] rounded-2xl p-4">
              <p className="text-xs font-medium text-[#556070]">Dobras programadas</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#b45309] mt-1">
                {weekStats.doubleCount}
              </p>
            </div>
            <div className="bg-white border border-[#e4e7ec] rounded-2xl p-4">
              <p className="text-xs font-medium text-[#556070]">Concluídos via QR</p>
              <p className="font-mono tabular-nums text-2xl font-bold text-[#15803d] mt-1">
                {weekStats.closedCount}/{weekStats.total}
              </p>
            </div>
          </div>

          <section className="bg-white border border-[#e4e7ec] rounded-2xl p-4 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e4e7ec]">
              <div>
                <h3 className="font-display text-base sm:text-lg font-bold text-[#0f172a]">
                  Semana {formatDateShortBR(weekDays[0])} a {formatDateShortBR(weekDays[6])}
                </h3>
                <p className="text-xs text-[#556070]">
                  Clique em &ldquo;QR Entrada&rdquo; ou &ldquo;QR Fechamento&rdquo; para exibir ou use &ldquo;Ler QR Code&rdquo; com o celular.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    const prev = new Date(weekStart);
                    prev.setDate(prev.getDate() - 7);
                    setWeekStart(prev);
                  }}
                  aria-label="Semana anterior"
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-[#e4e7ec] flex items-center justify-center hover:bg-[#f6f7f9] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setWeekStart(getMondayOfWeek(new Date()))}
                  className="min-h-[40px] px-3 rounded-xl border border-[#e4e7ec] text-xs font-semibold hover:bg-[#f6f7f9] cursor-pointer"
                >
                  Esta semana
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const next = new Date(weekStart);
                    next.setDate(next.getDate() + 7);
                    setWeekStart(next);
                  }}
                  aria-label="Próxima semana"
                  className="min-h-[40px] min-w-[40px] rounded-xl border border-[#e4e7ec] flex items-center justify-center hover:bg-[#f6f7f9] cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {slots.length === 0 ? (
              <div className="py-12 text-center space-y-3">
                <p className="text-sm font-semibold text-[#0f172a]">
                  Sua grade programativa ainda está vazia
                </p>
                <p className="text-xs text-[#556070] max-w-md mx-auto">
                  Crie o primeiro horário com dupla ou dobra, ou carregue uma grade exemplo para testar o fluxo de verificação por QR Code agora mesmo.
                </p>
                <div className="flex flex-wrap justify-center gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingSlot(null);
                      setSlotInitialDate(todayKey);
                      setSlotModalOpen(true);
                    }}
                    className="h-11 px-5 rounded-xl bg-[#0f2544] text-white text-xs font-bold hover:bg-[#17345e] cursor-pointer"
                  >
                    Criar primeiro horário
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSampleGrade}
                    disabled={loadingSample}
                    className="h-11 px-5 rounded-xl border border-[#e4e7ec] text-[#0f172a] text-xs font-semibold hover:bg-[#f6f7f9] cursor-pointer disabled:opacity-60"
                  >
                    {loadingSample ? 'Criando...' : 'Carregar grade exemplo'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-[#e4e7ec]">
                {weekDays.map((dk) => {
                  const daySlots = slotsByDate.get(dk) || [];
                  const isToday = dk === todayKey;
                  return (
                    <div
                      key={dk}
                      className="py-4 grid md:grid-cols-12 gap-3 md:gap-4 items-start"
                    >
                      <div className="md:col-span-2 flex md:flex-col items-baseline md:items-start justify-between gap-2">
                        <div>
                          <p
                            className={`text-sm font-bold ${
                              isToday ? 'text-[#0f2544]' : 'text-[#0f172a]'
                            }`}
                          >
                            {getWeekdayShort(dk)} · {formatDateShortBR(dk)}
                          </p>
                          <p className="text-[11px] text-[#556070]">
                            {isToday ? 'Hoje' : daySlots.length > 0 ? `${daySlots.length} horário${daySlots.length > 1 ? 's' : ''}` : 'Livre'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingSlot(null);
                            setSlotInitialDate(dk);
                            setSlotModalOpen(true);
                          }}
                          className="text-xs font-semibold text-[#0f2544] hover:underline cursor-pointer whitespace-nowrap"
                        >
                          + Horário
                        </button>
                      </div>

                      <div className="md:col-span-10 space-y-2.5">
                        {daySlots.length === 0 ? (
                          <p className="text-xs text-[#94a3b8] py-1">Nenhum turno escalado neste dia.</p>
                        ) : (
                          daySlots.map((slot) => (
                            <div
                              key={slot.id}
                              className={`p-3.5 sm:p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                                slot.status === 'concluido'
                                  ? 'bg-green-50/60 border-green-200'
                                  : slot.status === 'em_turno'
                                  ? 'bg-[#fef6df]/70 border-[#f2d68a]'
                                  : 'bg-[#fafafa] border-[#e4e7ec]'
                              }`}
                            >
                              <div className="min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-bold text-[#0f172a]">
                                  <span className="font-mono tabular-nums">
                                    {slot.startTime}–{slot.endTime}
                                  </span>
                                  <span aria-hidden="true" className="text-[#94a3b8]">·</span>
                                  <span className="truncate">{slot.workerNames.join(' + ')}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#556070]">
                                  <span className="font-semibold text-[#0f2544]">
                                    {slot.isPairShift ? 'Dupla' : 'Individual'}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span>{SHIFT_TYPE_LABELS[slot.shiftType]}</span>
                                  {slot.siteName && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{slot.siteName}</span>
                                    </>
                                  )}
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono tabular-nums">
                                    {formatBRL(slot.expectedAmount)}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span
                                    className={`font-semibold ${
                                      slot.status === 'concluido'
                                        ? 'text-[#15803d]'
                                        : slot.status === 'em_turno'
                                        ? 'text-[#92400e]'
                                        : slot.status === 'falta' || slot.status === 'cancelado'
                                        ? 'text-red-700'
                                        : 'text-[#0f172a]'
                                    }`}
                                  >
                                    {SLOT_STATUS_LABELS[slot.status]}
                                  </span>
                                </div>
                                {(slot.checkinVerifiedAt || slot.checkoutVerifiedAt) && (
                                  <p className="text-[11px] font-mono text-[#166534] tabular-nums">
                                    {slot.checkinVerifiedAt
                                      ? `Entrada QR: ${formatTimeFromIso(slot.checkinVerifiedAt)}`
                                      : ''}
                                    {slot.checkinVerifiedAt && slot.checkoutVerifiedAt ? ' · ' : ''}
                                    {slot.checkoutVerifiedAt
                                      ? `Fechamento QR: ${formatTimeFromIso(slot.checkoutVerifiedAt)}`
                                      : ''}
                                  </p>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {slot.status !== 'concluido' && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setQrDisplay({
                                        slot,
                                        mode: slot.status === 'em_turno' ? 'OUT' : 'IN',
                                      })
                                    }
                                    className={`min-h-[38px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                                      slot.status === 'em_turno'
                                        ? 'bg-[#15803d] text-white hover:bg-[#166534]'
                                        : 'bg-[#0f2544] text-white hover:bg-[#17345e]'
                                    }`}
                                  >
                                    <QrCode className="w-3.5 h-3.5" />
                                    {slot.status === 'em_turno' ? 'QR Fechamento' : 'QR Entrada'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingSlot(slot);
                                    setSlotModalOpen(true);
                                  }}
                                  aria-label="Editar horário"
                                  className="min-h-[38px] min-w-[38px] rounded-lg border border-[#e4e7ec] bg-white text-[#556070] hover:text-[#0f172a] inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteSlot(slot)}
                                  aria-label="Excluir horário"
                                  className="min-h-[38px] min-w-[38px] rounded-lg border border-[#e4e7ec] bg-white text-[#556070] hover:text-red-700 inline-flex items-center justify-center cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* Sub-tab 2: Equipe */}
      {subTab === 'equipe' && (
        <div className="grid lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleAddWorker}
            className="lg:col-span-5 bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6 space-y-4"
          >
            <div className="pb-3 border-b border-[#e4e7ec]">
              <h3 className="font-display text-lg font-bold text-[#0f172a]">
                Cadastrar trabalhador
              </h3>
              <p className="text-xs text-[#556070] mt-0.5">
                Cadastre sua equipe para montar duplas e escalas com um toque.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">Nome</label>
              <input
                type="text"
                required
                value={newWorkerName}
                onChange={(e) => setNewWorkerName(e.target.value)}
                maxLength={100}
                placeholder="Ex: Bruno"
                className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0f172a] mb-1">Função</label>
                <input
                  type="text"
                  value={newWorkerRole}
                  onChange={(e) => setNewWorkerRole(e.target.value)}
                  maxLength={60}
                  placeholder="Ex: Cozinha"
                  className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                  Diária (R$)
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={newWorkerRate}
                  onChange={(e) => setNewWorkerRate(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                WhatsApp (opcional)
              </label>
              <input
                type="tel"
                value={newWorkerPhone}
                onChange={(e) => setNewWorkerPhone(e.target.value)}
                maxLength={30}
                placeholder="11 99999-9999"
                className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
              />
            </div>
            <button
              type="submit"
              className="w-full min-h-[46px] rounded-xl bg-[#0f2544] text-white text-sm font-bold hover:bg-[#17345e] cursor-pointer"
            >
              Adicionar à equipe
            </button>
          </form>

          <section className="lg:col-span-7 bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6">
            <div className="pb-3 border-b border-[#e4e7ec] flex items-center justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#0f172a] inline-flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#0f2544]" />
                  Equipe cadastrada
                </h3>
                <p className="text-xs text-[#556070] mt-0.5">
                  Compartilhe o código <span className="font-mono font-bold text-[#0f2544]">{activeWorkspace.id}</span> com os trabalhadores para entrarem na escala.
                </p>
              </div>
            </div>

            {roster.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#556070]">
                Nenhum trabalhador cadastrado ainda.
              </p>
            ) : (
              <ul className="divide-y divide-[#e4e7ec]">
                {roster.map((w) => (
                  <li key={w.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-[#0f172a]">{w.name}</p>
                      <p className="text-xs text-[#556070]">
                        {w.role || 'Sem função'} · Diária {formatBRL(w.defaultRate)}
                        {w.phone ? ` · ${w.phone}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteWorker(w.id)}
                      aria-label="Remover"
                      className="p-2 text-[#556070] hover:text-red-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Sub-tab 3: Verificações QR */}
      {subTab === 'verificacoes' && (
        <section className="bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e4e7ec]">
            <div>
              <h3 className="font-display text-lg font-bold text-[#0f172a]">
                Registro de confirmações por QR Code
              </h3>
              <p className="text-xs text-[#556070] mt-0.5">
                Entradas verificadas e fechamentos de turno confirmados pelo celular.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="min-h-[42px] px-4 rounded-xl bg-[#15803d] text-white text-xs font-bold hover:bg-[#166534] inline-flex items-center gap-2 cursor-pointer"
            >
              <ScanLine className="w-4 h-4" />
              Escanear agora
            </button>
          </div>

          {slots.filter((s) => s.checkinVerifiedAt || s.checkoutVerifiedAt).length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-[#0f172a]">
                Nenhuma leitura QR confirmada ainda
              </p>
              <p className="text-xs text-[#556070] max-w-sm mx-auto">
                Abra o QR Code de um horário na grade e use &ldquo;Ler QR Code&rdquo; (câmera ou código manual) para registrar a entrada e depois confirmar o fechamento.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#e4e7ec]">
              {slots
                .filter((s) => s.checkinVerifiedAt || s.checkoutVerifiedAt)
                .map((s) => (
                  <li key={s.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#0f172a] inline-flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-[#15803d]" />
                        {formatDateShortBR(s.date)} · {s.workerNames.join(' + ')}
                        {s.isPairShift ? ' (Dupla)' : ''}
                      </p>
                      <p className="text-xs text-[#556070] tabular-nums">
                        {s.startTime}–{s.endTime} · {SHIFT_TYPE_LABELS[s.shiftType]} · {SLOT_STATUS_LABELS[s.status]}
                      </p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-mono text-[#0f172a]">
                        {s.checkinVerifiedAt && (
                          <span className="inline-flex items-center gap-1.5">
                            Entrada: {formatTimeFromIso(s.checkinVerifiedAt)}
                            {s.checkinGeo && (
                              <a
                                href={getGoogleMapsUrl(s.checkinGeo)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#0f2544] hover:underline inline-flex items-center gap-0.5 font-sans font-semibold"
                              >
                                Mapa <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </span>
                        )}
                        {s.checkoutVerifiedAt && (
                          <span className="inline-flex items-center gap-1.5 text-[#15803d]">
                            Fechamento: {formatTimeFromIso(s.checkoutVerifiedAt)}
                            {s.checkoutGeo && (
                              <a
                                href={getGoogleMapsUrl(s.checkoutGeo)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-[#0f2544] hover:underline inline-flex items-center gap-0.5 font-sans font-semibold"
                              >
                                Mapa <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </span>
                        )}
                      </div>
                    </div>

                    {s.status !== 'concluido' && (
                      <button
                        type="button"
                        onClick={() => setQrDisplay({ slot: s, mode: 'OUT' })}
                        className="min-h-[40px] px-3.5 rounded-xl bg-[#15803d] text-white text-xs font-bold hover:bg-[#166534] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <QrCode className="w-4 h-4" />
                        Confirmar fechamento
                      </button>
                    )}
                  </li>
                ))}
            </ul>
          )}
        </section>
      )}

      {/* Modals */}
      {slotModalOpen && (
        <ScheduleSlotModal
          workspace={activeWorkspace}
          roster={roster}
          editingSlot={editingSlot}
          initialDate={slotInitialDate}
          onClose={() => {
            setSlotModalOpen(false);
            setEditingSlot(null);
          }}
          onSave={handleSaveSlot}
        />
      )}

      {qrDisplay && (
        <QrCodeDisplayModal
          slot={qrDisplay.slot}
          initialMode={qrDisplay.mode}
          onClose={() => setQrDisplay(null)}
        />
      )}

      {scannerOpen && (
        <QrScannerModal
          onScanCode={handleScanCode}
          onClose={() => setScannerOpen(false)}
        />
      )}
    </div>
  );
}
