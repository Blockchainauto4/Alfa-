import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatBRL, toLocalDateKey } from '../lib/format';
import { SHIFT_TYPE_LABELS, type Shift } from '../types';

const MONTHS_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const WEEK_HEADER = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function CalendarWeekView({
  shifts,
  onSelectDate,
}: {
  shifts: Shift[];
  onSelectDate: (shift: Shift) => void;
}) {
  const [cursor, setCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const shiftsByDate = useMemo(() => {
    const map = new Map<string, Shift[]>();
    for (const s of shifts) {
      const list = map.get(s.date) || [];
      list.push(s);
      map.set(s.date, list);
    }
    return map;
  }, [shifts]);

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const todayKey = toLocalDateKey();

  const monthStats = useMemo(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}`;
    const inMonth = shifts.filter((s) => s.date.startsWith(prefix));
    const expected = inMonth.reduce((acc, s) => acc + (s.expectedAmount || 0), 0);
    const paid = inMonth.reduce((acc, s) => acc + (s.paidAmount || 0), 0);
    return {
      count: inMonth.length,
      expected,
      pending: Math.max(0, expected - paid),
    };
  }, [shifts, year, month]);

  const cells: Array<{ day: number | null; dateKey?: string }> = [];
  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ day: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const key = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push({ day: d, dateKey: key });
  }

  return (
    <section className="bg-white border border-[#e4e7ec] rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e4e7ec]">
        <div>
          <h2 className="font-display text-lg font-bold text-[#0f172a]">
            {MONTHS_PT[month]} de {year}
          </h2>
          <p className="text-xs text-[#556070] mt-0.5 tabular-nums">
            {monthStats.count} turno{monthStats.count === 1 ? '' : 's'} · Total{' '}
            {formatBRL(monthStats.expected)} · Pendente{' '}
            <span className="font-semibold text-[#b45309]">{formatBRL(monthStats.pending)}</span>
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
            aria-label="Mês anterior"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[#e4e7ec] text-[#0f172a] hover:bg-[#f6f7f9] flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => {
              const now = new Date();
              setCursor(new Date(now.getFullYear(), now.getMonth(), 1));
            }}
            className="min-h-[40px] px-3 rounded-xl border border-[#e4e7ec] text-xs font-semibold text-[#0f172a] hover:bg-[#f6f7f9] cursor-pointer"
          >
            Hoje
          </button>
          <button
            type="button"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
            aria-label="Próximo mês"
            className="min-h-[40px] min-w-[40px] rounded-xl border border-[#e4e7ec] text-[#0f172a] hover:bg-[#f6f7f9] flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 mt-4 mb-1 text-center text-xs font-semibold text-[#556070]">
        {WEEK_HEADER.map((w, i) => (
          <div
            key={w}
            className={`py-1 ${i === 5 ? 'text-[#92400e] font-bold' : ''}`}
          >
            {w}
            {i === 5 && <span className="hidden sm:inline text-[10px] font-medium ml-1">(pgto)</span>}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
        {cells.map((cell, idx) => {
          if (!cell.day || !cell.dateKey) {
            return <div key={`empty-${idx}`} className="min-h-[56px] sm:min-h-[72px]" />;
          }
          const dayShifts = shiftsByDate.get(cell.dateKey) || [];
          const hasShift = dayShifts.length > 0;
          const allPaid = hasShift && dayShifts.every((s) => s.paymentStatus === 'pago');
          const hasDouble = dayShifts.some((s) => s.shiftType === 'dobra');
          const isToday = cell.dateKey === todayKey;
          const isFriday = (firstWeekday + cell.day - 1) % 7 === 5;
          const dayTotal = dayShifts.reduce((acc, s) => acc + (s.expectedAmount || 0), 0);

          return (
            <button
              key={cell.dateKey}
              type="button"
              disabled={!hasShift}
              onClick={() => hasShift && onSelectDate(dayShifts[0])}
              className={`min-h-[56px] sm:min-h-[72px] p-1.5 sm:p-2 rounded-xl border text-left flex flex-col justify-between transition-colors ${
                hasShift
                  ? allPaid
                    ? 'bg-green-50/70 border-green-200 hover:bg-green-50 cursor-pointer'
                    : 'bg-[#fef6df]/80 border-[#f2d68a] hover:bg-[#fef6df] cursor-pointer'
                  : isToday
                  ? 'bg-[#f6f7f9] border-[#0f2544]'
                  : 'bg-white border-[#eceef2]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span
                  className={`font-mono tabular-nums text-xs font-bold ${
                    isToday ? 'text-[#0f2544]' : isFriday ? 'text-[#92400e]' : 'text-[#0f172a]'
                  }`}
                >
                  {cell.day}
                </span>
                {hasDouble ? (
                  <span className="text-[10px] font-bold text-[#92400e]">2×</span>
                ) : isFriday ? (
                  <span className="hidden sm:inline text-[9px] font-semibold text-[#92400e]">
                    pgto
                  </span>
                ) : null}
              </div>

              {hasShift && (
                <div className="min-w-0">
                  <p className="hidden sm:block text-[10px] font-semibold text-[#0f172a] truncate">
                    {dayShifts.length > 1
                      ? `${dayShifts.length} turnos`
                      : SHIFT_TYPE_LABELS[dayShifts[0].shiftType]}
                  </p>
                  <p
                    className={`font-mono tabular-nums text-[10px] sm:text-[11px] font-bold truncate ${
                      allPaid ? 'text-[#15803d]' : 'text-[#92400e]'
                    }`}
                  >
                    {formatBRL(dayTotal).replace(',00', '')}
                  </p>
                </div>
              )}
            </button>
          );
        })}
      </div>

      <div className="mt-4 pt-3 border-t border-[#e4e7ec] flex flex-wrap items-center gap-4 text-xs text-[#556070]">
        <span>Legenda:</span>
        <span className="font-medium text-[#15803d]">Verde = Pago</span>
        <span className="font-medium text-[#92400e]">Amarelo = Pendente / Parcial</span>
        <span className="font-medium text-[#0f172a]">2× = Dia com dobra</span>
        <span className="font-medium text-[#92400e]">Sex = Dia de pagamento</span>
      </div>
    </section>
  );
}
