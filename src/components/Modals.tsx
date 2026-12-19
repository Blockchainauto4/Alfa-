import { useEffect, useState } from 'react';
import { Check, Copy, ExternalLink, MapPin, X } from 'lucide-react';
import {
  calculateExpectedAmount,
  formatBRL,
  formatDateBR,
  formatDateShortBR,
  formatTimeFromIso,
  getWeekdayShort,
  toLocalDateKey,
} from '../lib/format';
import { findNearestLocation, getGoogleMapsUrl } from '../lib/geo';
import {
  PAYMENT_METHOD_LABELS,
  SHIFT_TYPE_LABELS,
  type PaymentMethod,
  type Shift,
  type ShiftType,
  type UserProfile,
  type WorkLocation,
} from '../types';

function ModalFrame({
  title,
  subtitle,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col border border-[#e4e7ec]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 pt-5 pb-4 border-b border-[#e4e7ec]">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0f172a]">{title}</h2>
            {subtitle && <p className="text-xs text-[#556070] mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] -mr-2 rounded-lg text-[#556070] hover:bg-[#f6f7f9] hover:text-[#0f172a] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="px-5 sm:px-6 py-5 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function ShiftModal({
  profile,
  locations,
  editingShift,
  onClose,
  onSaveNew,
  onSaveEdit,
}: {
  profile: UserProfile;
  locations: WorkLocation[];
  editingShift: Shift | null;
  onClose: () => void;
  onSaveNew: (data: {
    date: string;
    shiftType: ShiftType;
    siteName: string;
    startTime: string;
    endTime: string;
    breakMinutes: number;
    expectedAmount: number;
    paidAmount: number;
    notes: string;
  }) => Promise<void>;
  onSaveEdit: (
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
  ) => Promise<void>;
}) {
  const [date, setDate] = useState(editingShift?.date || toLocalDateKey());
  const [shiftType, setShiftType] = useState<ShiftType>(editingShift?.shiftType || 'normal');
  const [siteName, setSiteName] = useState(editingShift?.siteName || locations[0]?.name || '');
  const [startTime, setStartTime] = useState(
    editingShift ? formatTimeFromIso(editingShift.clockInAt) : '08:00'
  );
  const [endTime, setEndTime] = useState(
    editingShift && editingShift.clockOutAt ? formatTimeFromIso(editingShift.clockOutAt) : '17:00'
  );
  const [breakMinutes, setBreakMinutes] = useState(String(editingShift?.breakMinutes ?? 60));
  const [expectedAmount, setExpectedAmount] = useState(
    String(editingShift?.expectedAmount ?? calculateExpectedAmount('normal', profile))
  );
  const [paidAmount, setPaidAmount] = useState('0');
  const [notes, setNotes] = useState(editingShift?.notes || '');
  const [saving, setSaving] = useState(false);

  const handleTypeChange = (next: ShiftType) => {
    setShiftType(next);
    if (!editingShift) {
      setExpectedAmount(String(calculateExpectedAmount(next, profile)));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const common = {
        date,
        shiftType,
        siteName,
        startTime: startTime === '--:--' ? '08:00' : startTime,
        endTime: endTime === '--:--' ? '17:00' : endTime,
        breakMinutes: Number(breakMinutes) || 0,
        expectedAmount: Number(expectedAmount.replace(',', '.')) || 0,
        notes,
      };
      if (editingShift) {
        await onSaveEdit(editingShift, common);
      } else {
        await onSaveNew({
          ...common,
          paidAmount: Number(paidAmount.replace(',', '.')) || 0,
        });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title={editingShift ? 'Editar registro de turno' : 'Lançar dia trabalhado'}
      subtitle={
        editingShift
          ? `Registro de ${formatDateBR(editingShift.date)}`
          : 'Adicione dias anteriores ou turnos sem registro de GPS.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">Data</label>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">Tipo</label>
            <select
              value={shiftType}
              onChange={(e) => handleTypeChange(e.target.value as ShiftType)}
              className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm bg-white"
            >
              {(['normal', 'dobra', 'domingo', 'feriado', 'meia'] as ShiftType[]).map((t) => (
                <option key={t} value={t}>
                  {SHIFT_TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0f172a] mb-1">Local</label>
          <input
            type="text"
            value={siteName}
            onChange={(e) => setSiteName(e.target.value)}
            maxLength={120}
            placeholder="Ex: Unidade Centro"
            className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm"
          />
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">Entrada</label>
            <input
              type="time"
              required
              value={startTime === '--:--' ? '08:00' : startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="w-full h-11 px-2.5 rounded-xl border border-[#e4e7ec] text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">Saída</label>
            <input
              type="time"
              required
              value={endTime === '--:--' ? '17:00' : endTime}
              onChange={(e) => setEndTime(e.target.value)}
              className="w-full h-11 px-2.5 rounded-xl border border-[#e4e7ec] text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">Pausa (min)</label>
            <input
              type="number"
              min={0}
              max={720}
              value={breakMinutes}
              onChange={(e) => setBreakMinutes(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
            />
          </div>
        </div>

        <div className={`grid gap-3 ${editingShift ? 'grid-cols-1' : 'grid-cols-2'}`}>
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">
              Valor da diária (R$)
            </label>
            <input
              type="number"
              step="0.01"
              min={0}
              required
              value={expectedAmount}
              onChange={(e) => setExpectedAmount(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
            />
          </div>
          {!editingShift && (
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                Já pago (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
              />
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#0f172a] mb-1">Observações</label>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={500}
            rows={2}
            placeholder="Ex: Dobra combinada com o chefe."
            className="w-full p-3 rounded-xl border border-[#e4e7ec] text-sm resize-none"
          />
        </div>

        <div className="pt-2 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-xl border border-[#e4e7ec] text-sm font-semibold text-[#0f172a] hover:bg-[#f6f7f9] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 min-h-[48px] rounded-xl bg-[#0f2544] text-white text-sm font-bold hover:bg-[#17345e] cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Salvando...' : editingShift ? 'Salvar alterações' : 'Salvar dia'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function PaymentModal({
  shifts,
  preselectedShiftIds,
  onClose,
  onSave,
}: {
  shifts: Shift[];
  preselectedShiftIds: string[];
  onClose: () => void;
  onSave: (data: {
    amount: number;
    paidDate: string;
    method: PaymentMethod;
    referenceLabel: string;
    notes: string;
    linkedShiftIds: string[];
  }) => Promise<void>;
}) {
  const unpaidShifts = shifts
    .filter((s) => s.paymentStatus !== 'pago')
    .sort((a, b) => a.date.localeCompare(b.date));

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    preselectedShiftIds.filter((id) => unpaidShifts.some((s) => s.id === id))
  );
  const initialSum = unpaidShifts
    .filter((s) => selectedIds.includes(s.id))
    .reduce((acc, s) => acc + Math.max(0, s.expectedAmount - s.paidAmount), 0);

  const [amount, setAmount] = useState(initialSum > 0 ? String(initialSum.toFixed(2)) : '');
  const [paidDate, setPaidDate] = useState(toLocalDateKey());
  const [method, setMethod] = useState<PaymentMethod>('pix');
  const [referenceLabel, setReferenceLabel] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (selectedIds.length === 1 && !referenceLabel) {
      const target = unpaidShifts.find((s) => s.id === selectedIds[0]);
      if (target) {
        setReferenceLabel(`Referente a ${getWeekdayShort(target.date)} (${formatDateShortBR(target.date)})`);
      }
    }
  }, []);

  const toggleShift = (id: string) => {
    const next = selectedIds.includes(id)
      ? selectedIds.filter((item) => item !== id)
      : [...selectedIds, id].slice(0, 31);
    setSelectedIds(next);
    const sum = unpaidShifts
      .filter((s) => next.includes(s.id))
      .reduce((acc, s) => acc + Math.max(0, s.expectedAmount - s.paidAmount), 0);
    if (sum > 0) {
      setAmount(sum.toFixed(2));
    }
  };

  const selectedOwed = unpaidShifts
    .filter((s) => selectedIds.includes(s.id))
    .reduce((acc, s) => acc + Math.max(0, s.expectedAmount - s.paidAmount), 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(String(amount).replace(',', '.'));
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) return;
    setSaving(true);
    try {
      await onSave({
        amount: numericAmount,
        paidDate,
        method,
        referenceLabel,
        notes,
        linkedShiftIds: selectedIds,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalFrame
      title="Registrar pagamento recebido"
      subtitle="Marque quais dias esse valor quita para saber exatamente o que ainda falta."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">Valor (R$)</label>
            <input
              type="number"
              step="0.01"
              min="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="220.00"
              className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">Data</label>
            <input
              type="date"
              required
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
              className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">Forma</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as PaymentMethod)}
              className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm bg-white"
            >
              {(['pix', 'dinheiro', 'transferencia', 'outro'] as PaymentMethod[]).map((m) => (
                <option key={m} value={m}>
                  {PAYMENT_METHOD_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">Referência</label>
            <input
              type="text"
              value={referenceLabel}
              onChange={(e) => setReferenceLabel(e.target.value)}
              maxLength={120}
              placeholder="Ex: Referente a domingo"
              className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm"
            />
          </div>
        </div>

        {unpaidShifts.length > 0 && (
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-[#0f172a]">
                Vincular aos turnos pendentes
              </label>
              <span className="font-mono tabular-nums text-xs text-[#556070]">
                Selecionado: {formatBRL(selectedOwed)}
              </span>
            </div>
            <div className="max-h-48 overflow-y-auto divide-y divide-[#e4e7ec] border border-[#e4e7ec] rounded-xl">
              {unpaidShifts.map((s) => {
                const owed = Math.max(0, s.expectedAmount - s.paidAmount);
                const checked = selectedIds.includes(s.id);
                return (
                  <label
                    key={s.id}
                    className={`flex items-center justify-between gap-3 px-3.5 py-2.5 cursor-pointer transition-colors ${
                      checked ? 'bg-[#f6f7f9]' : 'hover:bg-[#fafafa]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleShift(s.id)}
                        className="w-4 h-4 accent-[#0f2544] shrink-0"
                      />
                      <span className="text-xs text-[#0f172a] truncate">
                        {formatDateShortBR(s.date)} ({getWeekdayShort(s.date)}) ·{' '}
                        {SHIFT_TYPE_LABELS[s.shiftType]}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-xs font-semibold text-[#b45309] shrink-0">
                      {formatBRL(owed)}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#0f172a] mb-1">
            Observação (opcional)
          </label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={400}
            placeholder="Ex: Pix enviado pelo responsável"
            className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm"
          />
        </div>

        <div className="pt-2 flex gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 min-h-[48px] rounded-xl border border-[#e4e7ec] text-sm font-semibold text-[#0f172a] hover:bg-[#f6f7f9] cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 min-h-[48px] rounded-xl bg-[#15803d] text-white text-sm font-bold hover:bg-[#166534] cursor-pointer disabled:opacity-60"
          >
            {saving ? 'Salvando...' : 'Confirmar recebimento'}
          </button>
        </div>
      </form>
    </ModalFrame>
  );
}

export function GeoProofModal({
  shift,
  locations,
  onClose,
}: {
  shift: Shift;
  locations: WorkLocation[];
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const inMatch = findNearestLocation(shift.clockInGeo, locations);
  const outMatch = findNearestLocation(shift.clockOutGeo, locations);

  const proofText = [
    `Comprovante de Ponto — ${formatDateBR(shift.date)} (${SHIFT_TYPE_LABELS[shift.shiftType]})`,
    shift.siteName ? `Local: ${shift.siteName}` : '',
    `Entrada: ${formatTimeFromIso(shift.clockInAt)}${
      shift.clockInGeo
        ? ` | GPS: ${shift.clockInGeo.lat}, ${shift.clockInGeo.lng} (±${shift.clockInGeo.accuracy} m) | ${getGoogleMapsUrl(shift.clockInGeo)}`
        : ' | Manual'
    }`,
    shift.status === 'closed'
      ? `Saída: ${formatTimeFromIso(shift.clockOutAt)}${
          shift.clockOutGeo
            ? ` | GPS: ${shift.clockOutGeo.lat}, ${shift.clockOutGeo.lng} (±${shift.clockOutGeo.accuracy} m) | ${getGoogleMapsUrl(shift.clockOutGeo)}`
            : ' | Sem GPS na saída'
        }`
      : 'Turno em andamento',
  ]
    .filter(Boolean)
    .join('\n');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(proofText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored silently
    }
  };

  return (
    <ModalFrame
      title="Comprovante de geolocalização"
      subtitle={`${formatDateBR(shift.date)} · ${SHIFT_TYPE_LABELS[shift.shiftType]}${
        shift.siteName ? ` · ${shift.siteName}` : ''
      }`}
      onClose={onClose}
    >
      <div className="space-y-4">
        <div className="py-3 border-b border-[#e4e7ec]">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-bold text-[#0f172a] inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-[#15803d]" />
              Entrada às {formatTimeFromIso(shift.clockInAt)}
            </span>
            {shift.clockInGeo && (
              <a
                href={getGoogleMapsUrl(shift.clockInGeo)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#0f2544] inline-flex items-center gap-1 hover:underline"
              >
                Ver no mapa
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
          {shift.clockInGeo ? (
            <div className="space-y-1 text-xs text-[#556070]">
              <p className="text-[#0f172a]">{shift.clockInGeo.address}</p>
              <p className="font-mono tabular-nums">
                {shift.clockInGeo.lat.toFixed(6)}, {shift.clockInGeo.lng.toFixed(6)} · Precisão ±
                {shift.clockInGeo.accuracy} m
              </p>
              {inMatch && (
                <p className={inMatch.withinRadius ? 'text-[#15803d] font-semibold' : 'text-[#b45309] font-semibold'}>
                  {inMatch.withinRadius
                    ? `Confirmado dentro do raio de ${inMatch.location.name} (${inMatch.distanceMeters} m)`
                    : `A ${inMatch.distanceMeters} m de ${inMatch.location.name} (raio ${inMatch.location.radiusMeters} m)`}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#556070]">Entrada registrada manualmente sem GPS.</p>
          )}
        </div>

        <div className="py-2">
          <div className="flex items-center justify-between gap-2 mb-1.5">
            <span className="text-xs font-bold text-[#0f172a] inline-flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-red-700" />
              {shift.status === 'closed'
                ? `Saída às ${formatTimeFromIso(shift.clockOutAt)}`
                : 'Saída ainda não registrada'}
            </span>
            {shift.clockOutGeo && (
              <a
                href={getGoogleMapsUrl(shift.clockOutGeo)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-[#0f2544] inline-flex items-center gap-1 hover:underline"
              >
                Ver no mapa
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            )}
          </div>
          {shift.clockOutGeo ? (
            <div className="space-y-1 text-xs text-[#556070]">
              <p className="text-[#0f172a]">{shift.clockOutGeo.address}</p>
              <p className="font-mono tabular-nums">
                {shift.clockOutGeo.lat.toFixed(6)}, {shift.clockOutGeo.lng.toFixed(6)} · Precisão ±
                {shift.clockOutGeo.accuracy} m
              </p>
              {outMatch && (
                <p className={outMatch.withinRadius ? 'text-[#15803d] font-semibold' : 'text-[#b45309] font-semibold'}>
                  {outMatch.withinRadius
                    ? `Confirmado dentro do raio de ${outMatch.location.name} (${outMatch.distanceMeters} m)`
                    : `A ${outMatch.distanceMeters} m de ${outMatch.location.name} (raio ${outMatch.location.radiusMeters} m)`}
                </p>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#556070]">
              {shift.status === 'closed'
                ? 'Sem coordenadas capturadas na saída.'
                : 'Ao bater a saída, as coordenadas serão salvas aqui.'}
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          className="w-full min-h-[48px] rounded-xl bg-[#0f2544] text-white text-sm font-semibold hover:bg-[#17345e] inline-flex items-center justify-center gap-2 cursor-pointer"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Comprovante copiado!' : 'Copiar comprovante GPS'}
        </button>
      </div>
    </ModalFrame>
  );
}
