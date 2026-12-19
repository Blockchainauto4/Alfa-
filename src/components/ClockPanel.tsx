import { useEffect, useMemo, useState } from 'react';
import {
  Coffee,
  ExternalLink,
  Loader2,
  MapPin,
  Navigation,
  Play,
  Plus,
  Square,
} from 'lucide-react';
import {
  calculateExpectedAmount,
  computeLiveShiftMinutes,
  formatBRL,
  formatDateShortBR,
  formatDuration,
  formatStopwatch,
  formatTimeFromIso,
  getCurrentPayCycle,
  getWeekdayFull,
  toLocalDateKey,
} from '../lib/format';
import {
  captureCurrentLocation,
  findNearestLocation,
  getGoogleMapsUrl,
} from '../lib/geo';
import {
  SHIFT_TYPE_LABELS,
  type GeoPointData,
  type Shift,
  type ShiftType,
  type UserProfile,
  type WorkLocation,
} from '../types';

interface ClockPanelProps {
  profile: UserProfile;
  shifts: Shift[];
  activeShift: Shift | null;
  locations: WorkLocation[];
  onClockIn: (params: {
    shiftType: ShiftType;
    siteName: string;
    notes: string;
    geo?: GeoPointData;
  }) => Promise<void>;
  onToggleBreak: (shift: Shift) => Promise<void>;
  onClockOut: (
    shift: Shift,
    params: { shiftType: ShiftType; expectedAmount: number; notes: string; geo?: GeoPointData }
  ) => Promise<void>;
  onOpenManualShift: () => void;
  onOpenPayment: (preselectedShiftIds?: string[]) => void;
  onOpenGeoProof: (shift: Shift) => void;
  onLoadSample: () => Promise<void>;
  loadingData: boolean;
}

export function ClockPanel({
  profile,
  shifts,
  activeShift,
  locations,
  onClockIn,
  onToggleBreak,
  onClockOut,
  onOpenManualShift,
  onOpenPayment,
  onOpenGeoProof,
  onLoadSample,
  loadingData,
}: ClockPanelProps) {
  const [now, setNow] = useState(() => new Date());
  const defaultTypeForToday: ShiftType = useMemo(
    () => (new Date().getDay() === 0 ? 'domingo' : 'normal'),
    []
  );

  const [selectedType, setSelectedType] = useState<ShiftType>(defaultTypeForToday);
  const [siteName, setSiteName] = useState(locations[0]?.name || '');
  const [notes, setNotes] = useState('');
  const [busyAction, setBusyAction] = useState<'gps_in' | 'manual_in' | 'break' | 'out' | 'sample' | null>(null);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [lastPreviewGeo, setLastPreviewGeo] = useState<GeoPointData | null>(null);

  // Sync active shift details when switching states
  useEffect(() => {
    if (activeShift) {
      setSelectedType(activeShift.shiftType);
      setSiteName(activeShift.siteName || '');
      setNotes(activeShift.notes || '');
    } else if (!siteName && locations[0]?.name) {
      setSiteName(locations[0].name);
    }
  }, [activeShift?.id]);

  // Real-time 1-second clock tick
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const summary = useMemo(() => {
    const totalExpected = shifts.reduce((acc, s) => acc + (s.expectedAmount || 0), 0);
    const totalPaid = shifts.reduce((acc, s) => acc + (s.paidAmount || 0), 0);
    const totalPending = Math.max(0, totalExpected - totalPaid);
    const pendingShifts = shifts.filter((s) => s.paymentStatus !== 'pago');
    const doublesCount = shifts.filter((s) => s.shiftType === 'dobra').length;
    const totalMinutes = shifts.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    return {
      daysCount: shifts.length,
      doublesCount,
      totalMinutes,
      totalExpected,
      totalPaid,
      totalPending,
      pendingShifts,
    };
  }, [shifts]);

  const activeSeconds = useMemo(() => {
    if (!activeShift) return 0;
    const startMs = new Date(activeShift.clockInAt).getTime();
    if (Number.isNaN(startMs)) return 0;
    let grossSec = Math.max(0, (now.getTime() - startMs) / 1000);
    let breakSec = (activeShift.breakMinutes || 0) * 60;
    if (activeShift.status === 'on_break' && activeShift.breakStartedAt) {
      const bMs = new Date(activeShift.breakStartedAt).getTime();
      if (!Number.isNaN(bMs)) {
        breakSec += Math.max(0, (now.getTime() - bMs) / 1000);
      }
    }
    return Math.max(0, Math.floor(grossSec - breakSec));
  }, [activeShift, now]);

  const nearestMatch = useMemo(
    () => findNearestLocation(lastPreviewGeo || activeShift?.clockInGeo, locations),
    [lastPreviewGeo, activeShift?.clockInGeo, locations]
  );

  const handleCheckGpsPreview = async () => {
    setGeoError(null);
    setGeoStatus('Buscando sinal GPS de alta precisão...');
    const res = await captureCurrentLocation();
    if (res.geo) {
      setLastPreviewGeo(res.geo);
      setGeoStatus(`Localização capturada (precisão ±${res.geo.accuracy} m).`);
      const match = findNearestLocation(res.geo, locations);
      if (match?.withinRadius && !siteName.trim()) {
        setSiteName(match.location.name);
      }
    } else {
      setGeoStatus(null);
      setGeoError(res.error || 'Não foi possível capturar o GPS.');
    }
  };

  const handleClockIn = async (withGps: boolean) => {
    setGeoError(null);
    setBusyAction(withGps ? 'gps_in' : 'manual_in');
    try {
      let geo: GeoPointData | undefined;
      if (withGps) {
        setGeoStatus('Capturando geolocalização para comprovar entrada...');
        const res = await captureCurrentLocation();
        if (res.geo) {
          geo = res.geo;
          setLastPreviewGeo(res.geo);
          setGeoStatus(null);
        } else {
          setGeoStatus(null);
          setGeoError(
            `${res.error || 'Sem sinal GPS.'} Se quiser registrar mesmo assim, toque em "Entrada sem GPS".`
          );
          return;
        }
      }
      const match = geo ? findNearestLocation(geo, locations) : null;
      const finalSite =
        siteName.trim() || (match?.withinRadius ? match.location.name : '') || profile.companyName || '';
      await onClockIn({
        shiftType: selectedType,
        siteName: finalSite,
        notes,
        geo,
      });
      setNotes('');
    } finally {
      setBusyAction(null);
    }
  };

  const handleBreak = async () => {
    if (!activeShift) return;
    setBusyAction('break');
    try {
      await onToggleBreak(activeShift);
    } finally {
      setBusyAction(null);
    }
  };

  const handleClockOut = async (withGps: boolean) => {
    if (!activeShift) return;
    setGeoError(null);
    setBusyAction('out');
    try {
      let geo: GeoPointData | undefined;
      if (withGps) {
        setGeoStatus('Capturando localização da saída...');
        const res = await captureCurrentLocation();
        if (res.geo) {
          geo = res.geo;
          setLastPreviewGeo(res.geo);
        }
        setGeoStatus(null);
      }
      const expected = calculateExpectedAmount(selectedType, profile);
      await onClockOut(activeShift, {
        shiftType: selectedType,
        expectedAmount: expected,
        notes,
        geo,
      });
      setNotes('');
      setSelectedType(defaultTypeForToday);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSample = async () => {
    setBusyAction('sample');
    try {
      await onLoadSample();
    } finally {
      setBusyAction(null);
    }
  };

  const expectedForSelection = calculateExpectedAmount(selectedType, profile);
  const recentShifts = shifts.slice(0, 5);
  const todayKey = toLocalDateKey(now);
  const payCycle = getCurrentPayCycle(now);

  return (
    <div className="space-y-6">
      {/* Main KPI Row — clean single-elevation hairline grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white border border-[#e4e7ec] rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[#556070]">Falta receber</p>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#b45309] mt-1.5">
            {loadingData ? '—' : formatBRL(summary.totalPending)}
          </p>
          <p className="text-xs text-[#556070] mt-1 truncate">
            {summary.pendingShifts.length === 0
              ? `Pgto sexta (${formatDateShortBR(payCycle.fridayKey)})`
              : `Pgto: Sex ${formatDateShortBR(payCycle.fridayKey)} (${payCycle.shortCountdown})`}
          </p>
        </div>

        <div className="bg-white border border-[#e4e7ec] rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[#556070]">Já recebido</p>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#15803d] mt-1.5">
            {loadingData ? '—' : formatBRL(summary.totalPaid)}
          </p>
          <p className="text-xs text-[#556070] mt-1 truncate">
            De {formatBRL(summary.totalExpected)} trabalhados
          </p>
        </div>

        <div className="bg-white border border-[#e4e7ec] rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[#556070]">Dias trabalhados</p>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#0f172a] mt-1.5">
            {loadingData ? '—' : summary.daysCount}
          </p>
          <p className="text-xs text-[#556070] mt-1 truncate">
            {summary.doublesCount} dobra{summary.doublesCount === 1 ? '' : 's'} registrada{summary.doublesCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white border border-[#e4e7ec] rounded-2xl p-4 sm:p-5">
          <p className="text-xs font-medium text-[#556070]">Horas somadas</p>
          <p className="font-mono tabular-nums text-xl sm:text-2xl font-bold text-[#0f172a] mt-1.5">
            {loadingData ? '—' : formatDuration(summary.totalMinutes)}
          </p>
          <p className="text-xs text-[#556070] mt-1 truncate">
            Diária normal {formatBRL(profile.regularRate)}
          </p>
        </div>
      </div>

      {/* Primary Two-Column Split: Clock Card + Recent Activity */}
      <div className="grid lg:grid-cols-12 gap-5 items-stretch">
        {/* Dominant Action Card: Clock-In / Active Shift */}
        <section className="lg:col-span-7 bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-7 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-start justify-between gap-3 pb-5 border-b border-[#e4e7ec]">
              <div>
                <p className="text-xs font-medium text-[#556070]">
                  {getWeekdayFull(todayKey)} · {formatDateShortBR(todayKey)}
                  {profile.companyName ? ` · ${profile.companyName}` : ''}
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-[#0f172a] tracking-tight mt-1">
                  {activeShift
                    ? activeShift.status === 'on_break'
                      ? 'Em intervalo agora'
                      : 'Turno em andamento'
                    : 'Registrar ponto'}
                </h2>
              </div>

              <div className="text-right">
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[#0f2544]">
                  {activeShift
                    ? formatStopwatch(activeSeconds)
                    : now.toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                </p>
                <p className="text-xs text-[#556070] mt-0.5">
                  {activeShift
                    ? `Entrada às ${formatTimeFromIso(activeShift.clockInAt)}${
                        activeShift.entrySource === 'gps' ? ' · GPS verificado' : ' · Manual'
                      }`
                    : 'Horário atual'}
                </p>
              </div>
            </div>

            {/* Shift Type Selector (interactive segmented buttons) */}
            <div className="mt-5">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#0f172a]">Tipo de turno</span>
                <span className="font-mono tabular-nums text-xs font-semibold text-[#0f2544]">
                  Valor previsto: {formatBRL(expectedForSelection)}
                </span>
              </div>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 p-1 bg-[#f6f7f9] rounded-xl">
                {(['normal', 'dobra', 'domingo', 'feriado', 'meia'] as ShiftType[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setSelectedType(t)}
                    className={`min-h-[40px] px-2 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap truncate ${
                      selectedType === t
                        ? 'bg-[#0f2544] text-white'
                        : 'text-[#556070] hover:text-[#0f172a] hover:bg-white/70'
                    }`}
                  >
                    {SHIFT_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>

            {/* Site & Notes */}
            <div className="mt-4 grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">
                  Local de trabalho
                </label>
                <input
                  type="text"
                  value={siteName}
                  onChange={(e) => setSiteName(e.target.value)}
                  disabled={Boolean(activeShift)}
                  list="saved-work-locations"
                  maxLength={120}
                  placeholder="Ex: Unidade Centro"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#e4e7ec] bg-white text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#0f2544]/20 focus:border-[#0f2544] disabled:bg-[#f6f7f9]"
                />
                <datalist id="saved-work-locations">
                  {locations.map((loc) => (
                    <option key={loc.id} value={loc.name} />
                  ))}
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#0f172a] mb-1.5">
                  Observação (opcional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={500}
                  placeholder="Ex: Escala trocada, fiz dobra"
                  className="w-full h-11 px-3.5 rounded-xl border border-[#e4e7ec] bg-white text-sm text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none focus:ring-2 focus:ring-[#0f2544]/20 focus:border-[#0f2544]"
                />
              </div>
            </div>

            {/* Live GPS Preview / Proof Line */}
            <div className="mt-4 pt-4 border-t border-[#e4e7ec] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-[#556070] min-w-0">
                <MapPin className="w-4 h-4 text-[#0f2544] shrink-0" />
                {lastPreviewGeo || activeShift?.clockInGeo ? (
                  <span className="truncate">
                    {(lastPreviewGeo || activeShift?.clockInGeo)?.address} · ±
                    {(lastPreviewGeo || activeShift?.clockInGeo)?.accuracy} m
                    {nearestMatch
                      ? ` · ${
                          nearestMatch.withinRadius
                            ? `Dentro de ${nearestMatch.location.name}`
                            : `${nearestMatch.distanceMeters} m de ${nearestMatch.location.name}`
                        }`
                      : ''}
                  </span>
                ) : (
                  <span>Toque em &ldquo;Testar GPS&rdquo; ou bata o ponto para capturar localização.</span>
                )}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {(lastPreviewGeo || activeShift?.clockInGeo) && (
                  <a
                    href={getGoogleMapsUrl((lastPreviewGeo || activeShift?.clockInGeo)!)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#0f2544] hover:underline whitespace-nowrap"
                  >
                    Abrir mapa
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={handleCheckGpsPreview}
                  className="inline-flex items-center gap-1 font-semibold text-[#0f2544] hover:underline cursor-pointer whitespace-nowrap"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  Testar GPS
                </button>
              </div>
            </div>

            {geoStatus && (
              <p className="mt-2 text-xs font-medium text-[#0f2544]">{geoStatus}</p>
            )}
            {geoError && (
              <p className="mt-2 text-xs font-medium text-red-700">{geoError}</p>
            )}
          </div>

          {/* Primary Action Buttons (Touch >= 48px) */}
          <div className="mt-6">
            {!activeShift ? (
              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={() => handleClockIn(true)}
                  disabled={busyAction !== null}
                  className="flex-1 min-h-[52px] px-5 rounded-xl bg-[#0f2544] text-white text-sm font-bold hover:bg-[#17345e] active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'gps_in' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <MapPin className="w-4 h-4" />
                  )}
                  Bater Entrada com GPS
                </button>
                <button
                  type="button"
                  onClick={() => handleClockIn(false)}
                  disabled={busyAction !== null}
                  className="min-h-[52px] px-5 rounded-xl border border-[#e4e7ec] bg-white text-[#0f172a] text-sm font-semibold hover:bg-[#f6f7f9] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  Entrada sem GPS
                </button>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={handleBreak}
                  disabled={busyAction !== null}
                  className="min-h-[52px] px-5 rounded-xl border border-[#e4e7ec] bg-[#f6f7f9] text-[#0f172a] text-sm font-semibold hover:bg-[#ebedf2] transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {activeShift.status === 'on_break' ? (
                    <>
                      <Play className="w-4 h-4" />
                      Voltar do intervalo
                    </>
                  ) : (
                    <>
                      <Coffee className="w-4 h-4" />
                      Iniciar intervalo
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleClockOut(true)}
                  disabled={busyAction !== null}
                  className="min-h-[52px] px-5 rounded-xl bg-red-700 text-white text-sm font-bold hover:bg-red-800 active:scale-[0.99] transition-all inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {busyAction === 'out' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Square className="w-4 h-4" />
                  )}
                  Bater Saída com GPS
                </button>
              </div>
            )}

            {activeShift && (
              <p className="text-xs text-[#556070] mt-2.5 text-center sm:text-left">
                Fez dobra hoje? Selecione &ldquo;Dobra&rdquo; acima antes de bater a saída para atualizar o valor automaticamente.
                {activeShift.breakMinutes > 0
                  ? ` · Intervalo acumulado: ${formatDuration(activeShift.breakMinutes)}.`
                  : ''}
              </p>
            )}
          </div>
        </section>

        {/* Right Column: Recent Days & Quick Actions */}
        <section className="lg:col-span-5 bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between pb-4 border-b border-[#e4e7ec]">
              <div>
                <h2 className="font-display text-lg font-bold text-[#0f172a]">
                  Últimos registros
                </h2>
                <p className="text-xs text-[#556070] mt-0.5">
                  Conferência rápida de dias e status
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenManualShift}
                className="min-h-[40px] px-3 rounded-lg border border-[#e4e7ec] text-xs font-semibold text-[#0f172a] hover:bg-[#f6f7f9] transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Lançar dia
              </button>
            </div>

            {recentShifts.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-semibold text-[#0f172a]">
                  Nenhum turno registrado ainda
                </p>
                <p className="text-xs text-[#556070] mt-1.5 max-w-xs mx-auto leading-relaxed">
                  Bata seu primeiro ponto com GPS ao lado, lance um dia anterior manualmente ou carregue uma semana de exemplo para testar.
                </p>
                <div className="mt-5 flex flex-col gap-2 max-w-[240px] mx-auto">
                  <button
                    type="button"
                    onClick={onOpenManualShift}
                    className="h-11 px-4 rounded-xl bg-[#0f2544] text-white text-xs font-semibold hover:bg-[#17345e] cursor-pointer"
                  >
                    Lançar primeiro dia
                  </button>
                  <button
                    type="button"
                    onClick={handleSample}
                    disabled={busyAction === 'sample'}
                    className="h-11 px-4 rounded-xl border border-[#e4e7ec] text-[#0f172a] text-xs font-semibold hover:bg-[#f6f7f9] cursor-pointer disabled:opacity-60"
                  >
                    {busyAction === 'sample'
                      ? 'Carregando...'
                      : 'Carregar semana exemplo'}
                  </button>
                </div>
              </div>
            ) : (
              <ul className="divide-y divide-[#e4e7ec]">
                {recentShifts.map((s) => {
                  const owed = Math.max(0, s.expectedAmount - s.paidAmount);
                  const liveMin =
                    s.status === 'closed' ? s.durationMinutes : computeLiveShiftMinutes(s, now.getTime());
                  return (
                    <li key={s.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[#0f172a] truncate">
                          {formatDateShortBR(s.date)} · {SHIFT_TYPE_LABELS[s.shiftType]}
                          {s.siteName ? ` · ${s.siteName}` : ''}
                        </p>
                        <p className="text-xs text-[#556070] mt-0.5 tabular-nums truncate">
                          {formatTimeFromIso(s.clockInAt)}
                          {s.status === 'closed' ? `–${formatTimeFromIso(s.clockOutAt)}` : ' (aberto)'}
                          {' · '}
                          {formatDuration(liveMin)}
                          {' · '}
                          {s.entrySource === 'gps' ? (
                            <button
                              type="button"
                              onClick={() => onOpenGeoProof(s)}
                              className="text-[#0f2544] font-semibold hover:underline cursor-pointer"
                            >
                              GPS
                            </button>
                          ) : (
                            'Manual'
                          )}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p className="font-mono tabular-nums text-sm font-bold text-[#0f172a]">
                          {formatBRL(s.expectedAmount)}
                        </p>
                        <p
                          className={`text-xs font-semibold mt-0.5 ${
                            s.paymentStatus === 'pago'
                              ? 'text-[#15803d]'
                              : s.paymentStatus === 'parcial'
                              ? 'text-[#b45309]'
                              : 'text-red-700'
                          }`}
                        >
                          {s.paymentStatus === 'pago'
                            ? 'Pago'
                            : s.paymentStatus === 'parcial'
                            ? `Falta ${formatBRL(owed)}`
                            : 'Pendente'}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {summary.totalPending > 0 && (
            <button
              type="button"
              onClick={() => onOpenPayment(summary.pendingShifts.slice(0, 1).map((s) => s.id))}
              className="mt-4 w-full min-h-[44px] px-4 rounded-xl bg-[#fef6df] text-[#92400e] border border-[#f5dfa0] text-xs font-bold hover:bg-[#fdeec4] transition-colors cursor-pointer"
            >
              Registrar pagamento recebido ({formatBRL(summary.totalPending)} pendentes)
            </button>
          )}
        </section>
      </div>
    </div>
  );
}
