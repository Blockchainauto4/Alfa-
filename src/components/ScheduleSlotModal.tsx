import { useState } from 'react';
import { Plus, Users, X } from 'lucide-react';
import { toLocalDateKey } from '../lib/format';
import {
  SHIFT_TYPE_LABELS,
  SLOT_STATUS_LABELS,
  type RosterWorker,
  type ScheduleSlot,
  type ShiftType,
  type SlotStatus,
  type Workspace,
} from '../types';

export function ScheduleSlotModal({
  workspace,
  roster,
  editingSlot,
  initialDate,
  onClose,
  onSave,
}: {
  workspace: Workspace;
  roster: RosterWorker[];
  editingSlot: ScheduleSlot | null;
  initialDate?: string;
  onClose: () => void;
  onSave: (data: {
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
  }) => Promise<void>;
}) {
  const defaultRateForType = (t: ShiftType) => {
    const reg = workspace.defaultRegularRate || 150;
    const sun = workspace.defaultSundayRate || 220;
    const mult = workspace.defaultDoubleMultiplier || 2;
    if (t === 'domingo' || t === 'feriado') return sun;
    if (t === 'dobra') return Number((reg * mult).toFixed(2));
    if (t === 'meia') return Number((reg * 0.5).toFixed(2));
    return reg;
  };

  const [date, setDate] = useState(editingSlot?.date || initialDate || toLocalDateKey());
  const [startTime, setStartTime] = useState(editingSlot?.startTime || '07:00');
  const [endTime, setEndTime] = useState(editingSlot?.endTime || '16:00');
  const [siteName, setSiteName] = useState(editingSlot?.siteName || workspace.unitName || workspace.name);
  const [shiftType, setShiftType] = useState<ShiftType>(editingSlot?.shiftType || 'normal');
  const [selectedIds, setSelectedIds] = useState<string[]>(editingSlot?.workerIds || []);
  const [selectedNames, setSelectedNames] = useState<string[]>(editingSlot?.workerNames || []);
  const [customWorker, setCustomWorker] = useState('');
  const [isPairShift, setIsPairShift] = useState(editingSlot?.isPairShift || false);
  const [expectedAmount, setExpectedAmount] = useState(
    String(editingSlot?.expectedAmount ?? defaultRateForType('normal'))
  );
  const [status, setStatus] = useState<SlotStatus>(editingSlot?.status || 'agendado');
  const [notes, setNotes] = useState(editingSlot?.notes || '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const activeRoster = roster.filter((w) => w.active);

  const toggleRosterWorker = (w: RosterWorker) => {
    if (selectedIds.includes(w.id)) {
      const nextIds = selectedIds.filter((id) => id !== w.id);
      const nextNames = selectedNames.filter((n) => n !== w.name);
      setSelectedIds(nextIds);
      setSelectedNames(nextNames);
      if (nextNames.length < 2) setIsPairShift(false);
    } else {
      if (selectedNames.length >= 6) return;
      const nextIds = [...selectedIds, w.id];
      const nextNames = selectedNames.includes(w.name)
        ? selectedNames
        : [...selectedNames, w.name];
      setSelectedIds(nextIds);
      setSelectedNames(nextNames);
      if (nextNames.length >= 2) setIsPairShift(true);
    }
  };

  const handleAddCustomWorker = () => {
    const clean = customWorker.trim();
    if (!clean || selectedNames.length >= 6) return;
    if (!selectedNames.includes(clean)) {
      const next = [...selectedNames, clean];
      setSelectedNames(next);
      if (next.length >= 2) setIsPairShift(true);
    }
    setCustomWorker('');
  };

  const handleRemoveName = (name: string) => {
    const rosterMatch = roster.find((r) => r.name === name);
    const nextNames = selectedNames.filter((n) => n !== name);
    setSelectedNames(nextNames);
    if (rosterMatch) {
      setSelectedIds((prev) => prev.filter((id) => id !== rosterMatch.id));
    }
    if (nextNames.length < 2) setIsPairShift(false);
  };

  const handleTypeChange = (next: ShiftType) => {
    setShiftType(next);
    if (!editingSlot) {
      setExpectedAmount(String(defaultRateForType(next)));
    }
    if (next === 'dobra' && startTime === '07:00' && endTime === '16:00') {
      setEndTime('21:00');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const finalNames = [...selectedNames];
    if (customWorker.trim() && !finalNames.includes(customWorker.trim()) && finalNames.length < 6) {
      finalNames.push(customWorker.trim());
    }
    if (finalNames.length === 0) {
      setError('Selecione ou digite pelo menos 1 trabalhador (ou 2 para formar dupla).');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        date,
        startTime,
        endTime,
        siteName,
        shiftType,
        workerNames: finalNames,
        workerIds: selectedIds,
        isPairShift: isPairShift || finalNames.length >= 2,
        expectedAmount: Number(expectedAmount.replace(',', '.')) || 0,
        status,
        notes,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-xl bg-white rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col border border-[#e4e7ec]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 pt-5 pb-4 border-b border-[#e4e7ec]">
          <div>
            <h2 className="font-display text-lg font-bold text-[#0f172a]">
              {editingSlot ? 'Editar horário na grade' : 'Novo horário na grade'}
            </h2>
            <p className="text-xs text-[#556070] mt-0.5">
              Adicione 1 pessoa, uma dupla (2×) ou dobra. QR Codes de entrada e fechamento são gerados automaticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] -mr-2 rounded-lg text-[#556070] hover:bg-[#f6f7f9] flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="px-5 sm:px-6 py-5 overflow-y-auto space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="col-span-2 sm:col-span-1">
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
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">Entrada</label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">Saída</label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
              />
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">Tipo de turno</label>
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
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">Local / setor</label>
              <input
                type="text"
                value={siteName}
                onChange={(e) => setSiteName(e.target.value)}
                maxLength={120}
                placeholder="Ex: Unidade Centro · Cozinha"
                className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm"
              />
            </div>
          </div>

          {/* Workers & Dupla Selection */}
          <div className="pt-3 border-t border-[#e4e7ec] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-bold text-[#0f172a] inline-flex items-center gap-1.5">
                <Users className="w-4 h-4 text-[#0f2544]" />
                Trabalhadores / Dupla ({selectedNames.length}/6)
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#0f172a] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPairShift || selectedNames.length >= 2}
                  onChange={(e) => setIsPairShift(e.target.checked)}
                  className="w-4 h-4 accent-[#0f2544]"
                />
                Horário em dupla
              </label>
            </div>

            {activeRoster.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {activeRoster.map((w) => {
                  const active = selectedIds.includes(w.id) || selectedNames.includes(w.name);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => toggleRosterWorker(w)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0f2544] border-[#0f2544] text-white'
                          : 'bg-[#f6f7f9] border-[#e4e7ec] text-[#0f172a] hover:bg-white'
                      }`}
                    >
                      {w.name}
                      {w.role ? ` · ${w.role}` : ''}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex gap-2">
              <input
                type="text"
                value={customWorker}
                onChange={(e) => setCustomWorker(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomWorker();
                  }
                }}
                maxLength={100}
                placeholder="Adicionar nome avulso (ex: Bruno)"
                className="flex-1 h-10 px-3 rounded-xl border border-[#e4e7ec] text-xs"
              />
              <button
                type="button"
                onClick={handleAddCustomWorker}
                className="h-10 px-3.5 rounded-xl border border-[#e4e7ec] bg-[#f6f7f9] text-xs font-semibold text-[#0f172a] hover:bg-[#ebedf2] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Incluir
              </button>
            </div>

            {selectedNames.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#0f172a]">
                <span className="text-[#556070]">Escalados:</span>
                {selectedNames.map((n) => (
                  <span key={n} className="inline-flex items-center gap-1 font-semibold">
                    {n}
                    <button
                      type="button"
                      onClick={() => handleRemoveName(n)}
                      className="text-[#556070] hover:text-red-700 cursor-pointer"
                      aria-label={`Remover ${n}`}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className={`grid gap-3 ${editingSlot ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div>
              <label className="block text-xs font-semibold text-[#0f172a] mb-1">
                Diária por pessoa (R$)
              </label>
              <input
                type="number"
                step="0.01"
                min={0}
                value={expectedAmount}
                onChange={(e) => setExpectedAmount(e.target.value)}
                className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm font-mono"
              />
            </div>
            {editingSlot && (
              <div>
                <label className="block text-xs font-semibold text-[#0f172a] mb-1">Status</label>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as SlotStatus)}
                  className="w-full h-11 px-3 rounded-xl border border-[#e4e7ec] text-sm bg-white"
                >
                  {(Object.keys(SLOT_STATUS_LABELS) as SlotStatus[]).map((st) => (
                    <option key={st} value={st}>
                      {SLOT_STATUS_LABELS[st]}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#0f172a] mb-1">
              Observações (opcional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              maxLength={400}
              rows={2}
              placeholder="Ex: Dupla responsável pelo fechamento da cozinha."
              className="w-full p-3 rounded-xl border border-[#e4e7ec] text-sm resize-none"
            />
          </div>

          {error && <p className="text-xs font-semibold text-red-700">{error}</p>}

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
              {saving ? 'Salvando...' : editingSlot ? 'Salvar alterações' : 'Adicionar à grade'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
