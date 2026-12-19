import { useMemo, useState } from 'react';
import { CheckCircle2, MapPin, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import {
  formatBRL,
  formatDateBR,
  formatDateShortBR,
  formatDuration,
  formatTimeFromIso,
  getWeekdayShort,
} from '../lib/format';
import {
  PAYMENT_STATUS_LABELS,
  SHIFT_TYPE_LABELS,
  type Shift,
} from '../types';

type FilterKey = 'todos' | 'pendentes' | 'pagos' | 'dobras';

interface ShiftListProps {
  shifts: Shift[];
  onAddManual: () => void;
  onEdit: (shift: Shift) => void;
  onDelete: (shift: Shift) => Promise<void>;
  onOpenGeoProof: (shift: Shift) => void;
  onPayShift: (shiftId: string) => void;
}

export function ShiftList({
  shifts,
  onAddManual,
  onEdit,
  onDelete,
  onOpenGeoProof,
  onPayShift,
}: ShiftListProps) {
  const [filter, setFilter] = useState<FilterKey>('todos');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shifts.filter((s) => {
      if (filter === 'pendentes' && s.paymentStatus === 'pago') return false;
      if (filter === 'pagos' && s.paymentStatus !== 'pago') return false;
      if (filter === 'dobras' && s.shiftType !== 'dobra') return false;
      if (q) {
        const hay = `${s.date} ${formatDateBR(s.date)} ${getWeekdayShort(s.date)} ${
          SHIFT_TYPE_LABELS[s.shiftType]
        } ${s.siteName} ${s.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [shifts, filter, search]);

  const filteredPending = useMemo(
    () => filtered.reduce((acc, s) => acc + Math.max(0, s.expectedAmount - s.paidAmount), 0),
    [filtered]
  );

  const handleConfirmDelete = async (shift: Shift) => {
    await onDelete(shift);
    setConfirmDeleteId(null);
  };

  return (
    <div className="bg-white border border-[#e4e7ec] rounded-2xl overflow-hidden">
      <div className="p-4 sm:p-6 border-b border-[#e4e7ec] flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0f172a]">
              Histórico de dias trabalhados
            </h2>
            <p className="text-xs text-[#556070] mt-0.5 tabular-nums">
              {filtered.length} registro{filtered.length === 1 ? '' : 's'} · Falta receber:{' '}
              <span className="font-semibold text-[#b45309]">{formatBRL(filteredPending)}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onAddManual}
            className="min-h-[42px] px-4 rounded-xl bg-[#0f2544] text-white text-xs font-bold hover:bg-[#17345e] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Lançar dia
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#f6f7f9] rounded-xl overflow-x-auto">
            {(
              [
                ['todos', 'Todos'],
                ['pendentes', 'Pendentes'],
                ['pagos', 'Pagos'],
                ['dobras', 'Dobras'],
              ] as Array<[FilterKey, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`min-h-[36px] px-3.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  filter === key
                    ? 'bg-white text-[#0f172a] shadow-xs'
                    : 'text-[#556070] hover:text-[#0f172a]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-[#94a3b8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar data, local ou obs..."
              className="w-full h-10 pl-9 pr-3 rounded-xl border border-[#e4e7ec] text-xs text-[#0f172a] placeholder:text-[#94a3b8] focus:outline-none focus:border-[#0f2544]"
            />
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-10 text-center">
          <p className="text-sm font-semibold text-[#0f172a]">
            Nenhum dia encontrado nesse filtro
          </p>
          <p className="text-xs text-[#556070] mt-1">
            Mude o filtro ou adicione um novo registro de trabalho.
          </p>
        </div>
      ) : (
        <>
          {/* Desktop table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#e4e7ec] text-xs font-semibold text-[#556070] bg-[#fafafa]">
                  <th className="py-3 pl-6 pr-3">Data</th>
                  <th className="py-3 px-3">Turno e local</th>
                  <th className="py-3 px-3">Horário</th>
                  <th className="py-3 px-3">Prova</th>
                  <th className="py-3 px-3 text-right">Valor</th>
                  <th className="py-3 px-3 text-right">Pago</th>
                  <th className="py-3 px-3">Situação</th>
                  <th className="py-3 pl-3 pr-6 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e4e7ec] text-sm">
                {filtered.map((s) => {
                  const owed = Math.max(0, s.expectedAmount - s.paidAmount);
                  return (
                    <tr key={s.id} className="hover:bg-[#fafafa] transition-colors">
                      <td className="py-3.5 pl-6 pr-3 whitespace-nowrap font-mono tabular-nums text-xs text-[#0f172a]">
                        <span className="font-semibold">{formatDateShortBR(s.date)}</span>
                        <span className="text-[#556070] ml-1.5 font-sans">
                          {getWeekdayShort(s.date)}
                        </span>
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-[#0f172a] text-xs">
                          {SHIFT_TYPE_LABELS[s.shiftType]}
                          {s.siteName ? ` · ${s.siteName}` : ''}
                        </p>
                        {s.notes && (
                          <p className="text-xs text-[#556070] truncate max-w-[240px] mt-0.5">
                            {s.notes}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap font-mono tabular-nums text-xs text-[#556070]">
                        {formatTimeFromIso(s.clockInAt)}–
                        {s.status === 'closed' ? formatTimeFromIso(s.clockOutAt) : 'aberto'}
                        <span className="ml-1.5 text-[#0f172a]">
                          ({formatDuration(s.durationMinutes || 0)})
                        </span>
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-xs">
                        {s.entrySource === 'gps' ? (
                          <button
                            type="button"
                            onClick={() => onOpenGeoProof(s)}
                            className="inline-flex items-center gap-1 font-semibold text-[#0f2544] hover:underline cursor-pointer"
                          >
                            <MapPin className="w-3.5 h-3.5" />
                            Ver GPS
                          </button>
                        ) : (
                          <span className="text-[#556070]">Manual</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-right font-mono tabular-nums text-xs font-semibold text-[#0f172a]">
                        {formatBRL(s.expectedAmount)}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-right font-mono tabular-nums text-xs text-[#15803d]">
                        {formatBRL(s.paidAmount)}
                      </td>
                      <td className="py-3.5 px-3 whitespace-nowrap text-xs font-semibold">
                        <span
                          className={
                            s.paymentStatus === 'pago'
                              ? 'text-[#15803d]'
                              : s.paymentStatus === 'parcial'
                              ? 'text-[#b45309]'
                              : 'text-red-700'
                          }
                        >
                          {PAYMENT_STATUS_LABELS[s.paymentStatus]}
                          {s.paymentStatus === 'parcial' ? ` (falta ${formatBRL(owed)})` : ''}
                        </span>
                      </td>
                      <td className="py-3.5 pl-3 pr-6 whitespace-nowrap text-right">
                        {confirmDeleteId === s.id ? (
                          <div className="inline-flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() => handleConfirmDelete(s)}
                              className="font-bold text-red-700 hover:underline cursor-pointer"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="text-[#556070] hover:text-[#0f172a] cursor-pointer"
                            >
                              Não
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            {s.paymentStatus !== 'pago' && (
                              <button
                                type="button"
                                onClick={() => onPayShift(s.id)}
                                title="Registrar pagamento"
                                className="h-8 px-2 rounded-lg text-[#15803d] hover:bg-green-50 inline-flex items-center cursor-pointer"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onEdit(s)}
                              title="Editar"
                              className="h-8 w-8 rounded-lg text-[#556070] hover:bg-[#f6f7f9] hover:text-[#0f172a] inline-flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(s.id)}
                              title="Excluir"
                              className="h-8 w-8 rounded-lg text-[#556070] hover:bg-red-50 hover:text-red-700 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile touch rows */}
          <ul className="md:hidden divide-y divide-[#e4e7ec]">
            {filtered.map((s) => {
              const owed = Math.max(0, s.expectedAmount - s.paidAmount);
              return (
                <li key={s.id} className="p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0f172a] truncate">
                        {formatDateShortBR(s.date)} ({getWeekdayShort(s.date)}) ·{' '}
                        {SHIFT_TYPE_LABELS[s.shiftType]}
                      </p>
                      <p className="text-xs text-[#556070] mt-0.5 tabular-nums truncate">
                        {formatTimeFromIso(s.clockInAt)}–
                        {s.status === 'closed' ? formatTimeFromIso(s.clockOutAt) : 'aberto'}
                        {s.siteName ? ` · ${s.siteName}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums text-sm font-bold text-[#0f172a]">
                        {formatBRL(s.expectedAmount)}
                      </p>
                      <p
                        className={`text-xs font-semibold ${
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
                  </div>
                  {s.notes && <p className="text-xs text-[#556070]">{s.notes}</p>}
                  <div className="flex flex-wrap items-center gap-3 text-xs pt-1">
                    {s.entrySource === 'gps' && (
                      <button
                        type="button"
                        onClick={() => onOpenGeoProof(s)}
                        className="min-h-[36px] inline-flex items-center gap-1 font-semibold text-[#0f2544] cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Ver GPS
                      </button>
                    )}
                    {s.paymentStatus !== 'pago' && (
                      <button
                        type="button"
                        onClick={() => onPayShift(s.id)}
                        className="min-h-[36px] inline-flex items-center gap-1 font-semibold text-[#15803d] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Marcar pago
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onEdit(s)}
                      className="min-h-[36px] inline-flex items-center gap-1 font-medium text-[#556070] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Editar
                    </button>
                    {confirmDeleteId === s.id ? (
                      <span className="inline-flex items-center gap-2 ml-auto">
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(s)}
                          className="min-h-[36px] font-bold text-red-700 cursor-pointer"
                        >
                          Excluir
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[36px] text-[#556070] cursor-pointer"
                        >
                          Cancelar
                        </button>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(s.id)}
                        className="min-h-[36px] ml-auto inline-flex items-center gap-1 text-[#556070] hover:text-red-700 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
