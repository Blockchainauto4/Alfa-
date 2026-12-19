import { useMemo, useState } from 'react';
import { CalendarDays, Plus, Trash2 } from 'lucide-react';
import {
  formatBRL,
  formatDateBR,
  formatDateShortBR,
  getCurrentPayCycle,
} from '../lib/format';
import {
  PAYMENT_METHOD_LABELS,
  SHIFT_TYPE_LABELS,
  type Payment,
  type Shift,
} from '../types';

export function PaymentsView({
  shifts,
  payments,
  onOpenNewPayment,
  onDeletePayment,
}: {
  shifts: Shift[];
  payments: Payment[];
  onOpenNewPayment: (preselectedShiftIds?: string[]) => void;
  onDeletePayment: (payment: Payment) => Promise<void>;
}) {
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const payCycle = useMemo(() => getCurrentPayCycle(), []);

  const summary = useMemo(() => {
    const totalExpected = shifts.reduce((acc, s) => acc + (s.expectedAmount || 0), 0);
    const totalPaidOnShifts = shifts.reduce((acc, s) => acc + (s.paidAmount || 0), 0);
    const totalReceivedRecords = payments.reduce((acc, p) => acc + (p.amount || 0), 0);
    const pendingShifts = shifts.filter((s) => s.paymentStatus !== 'pago');
    const dueThisFridayShifts = pendingShifts.filter((s) => s.date <= payCycle.fridayKey);
    const dueThisFridayTotal = dueThisFridayShifts.reduce(
      (acc, s) => acc + Math.max(0, s.expectedAmount - s.paidAmount),
      0
    );
    return {
      totalExpected,
      totalPaidOnShifts,
      totalReceivedRecords,
      totalPending: Math.max(0, totalExpected - totalPaidOnShifts),
      pendingShifts,
      dueThisFridayShifts,
      dueThisFridayTotal,
    };
  }, [shifts, payments, payCycle.fridayKey]);

  const shiftMap = useMemo(() => {
    const map = new Map<string, Shift>();
    for (const s of shifts) map.set(s.id, s);
    return map;
  }, [shifts]);

  return (
    <div className="space-y-6">
      {/* Friday payment day banner */}
      <section className="bg-white border border-[#e4e7ec] rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#fef6df] text-[#92400e] flex items-center justify-center shrink-0">
            <CalendarDays className="w-5 h-5" />
          </div>
          <div>
            <p className="text-sm font-bold text-[#0f172a]">
              Dia de pagamento: Sexta-feira ({formatDateShortBR(payCycle.fridayKey)} ·{' '}
              {payCycle.shortCountdown})
            </p>
            <p className="text-xs text-[#556070] mt-0.5 tabular-nums">
              Fechamento semanal ({payCycle.label}) · Previsto para receber até esta sexta:{' '}
              <span className="font-semibold text-[#b45309]">
                {formatBRL(summary.dueThisFridayTotal)}
              </span>
            </p>
          </div>
        </div>

        {summary.dueThisFridayShifts.length > 0 && (
          <button
            type="button"
            onClick={() => onOpenNewPayment(summary.dueThisFridayShifts.map((s) => s.id))}
            className="min-h-[42px] px-4 rounded-xl bg-[#15803d] text-white text-xs font-bold hover:bg-[#166534] cursor-pointer whitespace-nowrap shrink-0"
          >
            Quitar sexta ({formatBRL(summary.dueThisFridayTotal)})
          </button>
        )}
      </section>

      {/* Financial summary strip */}
      <div className="grid sm:grid-cols-3 gap-4">
        <div className="bg-white border border-[#e4e7ec] rounded-2xl p-5">
          <p className="text-xs font-medium text-[#556070]">Total trabalhado</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#0f172a] mt-1.5">
            {formatBRL(summary.totalExpected)}
          </p>
          <p className="text-xs text-[#556070] mt-1">
            {shifts.length} turno{shifts.length === 1 ? '' : 's'} lançado{shifts.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white border border-[#e4e7ec] rounded-2xl p-5">
          <p className="text-xs font-medium text-[#556070]">Total recebido</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#15803d] mt-1.5">
            {formatBRL(summary.totalPaidOnShifts)}
          </p>
          <p className="text-xs text-[#556070] mt-1">
            {payments.length} pagamento{payments.length === 1 ? '' : 's'} registrado{payments.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="bg-white border border-[#e4e7ec] rounded-2xl p-5">
          <p className="text-xs font-medium text-[#556070]">Saldo a receber</p>
          <p className="font-mono tabular-nums text-2xl font-bold text-[#b45309] mt-1.5">
            {formatBRL(summary.totalPending)}
          </p>
          <p className="text-xs text-[#556070] mt-1">
            {summary.pendingShifts.length} turno{summary.pendingShifts.length === 1 ? '' : 's'} pendente{summary.pendingShifts.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Two-column ledger: Pending shifts + Received payments */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-5 bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 pb-4 border-b border-[#e4e7ec]">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0f172a]">
                Turnos em aberto
              </h2>
              <p className="text-xs text-[#556070] mt-0.5">
                Dias que ainda não foram quitados
              </p>
            </div>
            {summary.pendingShifts.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenNewPayment(summary.pendingShifts.map((s) => s.id))}
                className="min-h-[38px] px-3 rounded-lg bg-[#15803d] text-white text-xs font-semibold hover:bg-[#166534] cursor-pointer whitespace-nowrap"
              >
                Quitar todos
              </button>
            )}
          </div>

          {summary.pendingShifts.length === 0 ? (
            <p className="py-8 text-center text-sm text-[#556070]">
              Nenhum turno pendente no momento.
            </p>
          ) : (
            <ul className="divide-y divide-[#e4e7ec]">
              {summary.pendingShifts.map((s) => {
                const owed = Math.max(0, s.expectedAmount - s.paidAmount);
                return (
                  <li key={s.id} className="py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0f172a] truncate">
                        {formatDateShortBR(s.date)} · {SHIFT_TYPE_LABELS[s.shiftType]}
                      </p>
                      <p className="text-xs text-[#556070] truncate">
                        {s.siteName || 'Sem local'}
                        {s.paidAmount > 0 ? ` · Já pago ${formatBRL(s.paidAmount)}` : ''}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums text-sm font-bold text-[#b45309]">
                        {formatBRL(owed)}
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenNewPayment([s.id])}
                        className="text-xs font-semibold text-[#15803d] hover:underline cursor-pointer"
                      >
                        Dar baixa
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="lg:col-span-7 bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#e4e7ec]">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0f172a]">
                Pagamentos recebidos
              </h2>
              <p className="text-xs text-[#556070] mt-0.5">
                Histórico de Pix, dinheiro e transferências vinculadas
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenNewPayment()}
              className="min-h-[42px] px-4 rounded-xl bg-[#0f2544] text-white text-xs font-bold hover:bg-[#17345e] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Registrar recebimento
            </button>
          </div>

          {payments.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-semibold text-[#0f172a]">
                Nenhum pagamento lançado ainda
              </p>
              <p className="text-xs text-[#556070] mt-1 max-w-xs mx-auto">
                Quando receber um Pix ou diária, lance aqui e marque o dia correspondente para nunca confundir os acertos.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#e4e7ec]">
              {payments.map((p) => {
                const linkedLabels = p.linkedShiftIds
                  .map((id) => shiftMap.get(id))
                  .filter((s): s is Shift => Boolean(s))
                  .map((s) => `${formatDateShortBR(s.date)} (${SHIFT_TYPE_LABELS[s.shiftType]})`);
                return (
                  <li key={p.id} className="py-4 flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#0f172a]">
                        {p.referenceLabel || 'Pagamento recebido'}
                      </p>
                      <p className="text-xs text-[#556070] mt-0.5">
                        {formatDateBR(p.paidDate)} · {PAYMENT_METHOD_LABELS[p.method]}
                      </p>
                      {linkedLabels.length > 0 && (
                        <p className="text-xs text-[#0f2544] font-medium mt-1">
                          Quitou: {linkedLabels.join(', ')}
                        </p>
                      )}
                      {p.notes && <p className="text-xs text-[#556070] mt-1">{p.notes}</p>}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono tabular-nums text-base font-bold text-[#15803d]">
                        {formatBRL(p.amount)}
                      </p>
                      {confirmDeleteId === p.id ? (
                        <div className="mt-1 inline-flex items-center gap-2 text-xs">
                          <button
                            type="button"
                            onClick={async () => {
                              await onDeletePayment(p);
                              setConfirmDeleteId(null);
                            }}
                            className="font-bold text-red-700 hover:underline cursor-pointer"
                          >
                            Estornar
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="text-[#556070] cursor-pointer"
                          >
                            Não
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(p.id)}
                          title="Excluir e reabrir turnos"
                          className="mt-1 inline-flex items-center gap-1 text-xs text-[#556070] hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Estornar
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
