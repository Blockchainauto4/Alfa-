import { useMemo, useState } from 'react';
import { Check, Copy, Download, MessageCircle, Printer } from 'lucide-react';
import {
  buildCsvContent,
  buildWhatsAppHref,
  buildWhatsAppReportText,
  downloadFile,
  formatBRL,
  formatDateBR,
  formatDateShortBR,
  formatDuration,
  formatTimeFromIso,
  getCurrentPayCycle,
  getWeekdayShort,
  toLocalDateKey,
} from '../lib/format';
import {
  PAYMENT_STATUS_LABELS,
  SHIFT_TYPE_LABELS,
  type Payment,
  type Shift,
  type UserProfile,
} from '../types';

type PeriodPreset = 'sexta' | 'semana' | 'quinzena' | 'mes' | 'tudo' | 'personalizado';

export function ReportsView({
  profile,
  shifts,
  payments,
}: {
  profile: UserProfile;
  shifts: Shift[];
  payments: Payment[];
}) {
  const today = toLocalDateKey();
  const weekAgoDate = new Date();
  weekAgoDate.setDate(weekAgoDate.getDate() - 6);

  const [preset, setPreset] = useState<PeriodPreset>('sexta');
  const [startDate, setStartDate] = useState(toLocalDateKey(weekAgoDate));
  const [endDate, setEndDate] = useState(today);
  const [onlyPending, setOnlyPending] = useState(false);
  const [includeGpsLinks, setIncludeGpsLinks] = useState(true);
  const [copied, setCopied] = useState(false);

  const { rangeStart, rangeEnd, periodLabel } = useMemo(() => {
    const now = new Date();
    if (preset === 'sexta') {
      const cycle = getCurrentPayCycle(now);
      return {
        rangeStart: cycle.startKey,
        rangeEnd: cycle.endKey,
        periodLabel: `Fechamento de sexta (${cycle.label})`,
      };
    }
    if (preset === 'semana') {
      const s = new Date(now);
      s.setDate(s.getDate() - 6);
      const sk = toLocalDateKey(s);
      const ek = toLocalDateKey(now);
      return {
        rangeStart: sk,
        rangeEnd: ek,
        periodLabel: `${formatDateShortBR(sk)} a ${formatDateShortBR(ek)} (7 dias)`,
      };
    }
    if (preset === 'quinzena') {
      const s = new Date(now);
      s.setDate(s.getDate() - 14);
      const sk = toLocalDateKey(s);
      const ek = toLocalDateKey(now);
      return {
        rangeStart: sk,
        rangeEnd: ek,
        periodLabel: `${formatDateShortBR(sk)} a ${formatDateShortBR(ek)} (15 dias)`,
      };
    }
    if (preset === 'mes') {
      const sk = toLocalDateKey(new Date(now.getFullYear(), now.getMonth(), 1));
      const ek = toLocalDateKey(new Date(now.getFullYear(), now.getMonth() + 1, 0));
      return {
        rangeStart: sk,
        rangeEnd: ek,
        periodLabel: `${formatDateBR(sk)} a ${formatDateBR(ek)}`,
      };
    }
    if (preset === 'personalizado') {
      return {
        rangeStart: startDate,
        rangeEnd: endDate,
        periodLabel: `${formatDateBR(startDate)} a ${formatDateBR(endDate)}`,
      };
    }
    return {
      rangeStart: '0000-01-01',
      rangeEnd: '9999-12-31',
      periodLabel: 'Todo o histórico',
    };
  }, [preset, startDate, endDate]);

  const filteredShifts = useMemo(
    () =>
      shifts
        .filter((s) => s.date >= rangeStart && s.date <= rangeEnd)
        .filter((s) => (onlyPending ? s.paymentStatus !== 'pago' : true))
        .sort((a, b) => a.date.localeCompare(b.date)),
    [shifts, rangeStart, rangeEnd, onlyPending]
  );

  const filteredPayments = useMemo(
    () => payments.filter((p) => p.paidDate >= rangeStart && p.paidDate <= rangeEnd),
    [payments, rangeStart, rangeEnd]
  );

  const stats = useMemo(() => {
    const totalExpected = filteredShifts.reduce((acc, s) => acc + (s.expectedAmount || 0), 0);
    const totalPaid = filteredShifts.reduce((acc, s) => acc + (s.paidAmount || 0), 0);
    const totalMinutes = filteredShifts.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
    const gpsCount = filteredShifts.filter((s) => s.entrySource === 'gps').length;
    return {
      totalExpected,
      totalPaid,
      totalPending: Math.max(0, totalExpected - totalPaid),
      totalMinutes,
      gpsCount,
    };
  }, [filteredShifts]);

  const reportText = useMemo(
    () =>
      buildWhatsAppReportText({
        profile,
        shifts: filteredShifts,
        payments: filteredPayments,
        periodLabel,
        onlyPending,
        includeGpsLinks,
      }),
    [profile, filteredShifts, filteredPayments, periodLabel, onlyPending, includeGpsLinks]
  );

  const whatsAppHref = useMemo(
    () => buildWhatsAppHref(profile.supervisorPhone, reportText),
    [profile.supervisorPhone, reportText]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(reportText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildCsvContent(filteredShifts);
    downloadFile(
      `\uFEFF${csv}`,
      `relatorio-ponto-${toLocalDateKey()}.csv`,
      'text/csv;charset=utf-8;'
    );
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6 print-full">
      {/* Controls Bar (hidden when printing) */}
      <section className="no-print bg-white border border-[#e4e7ec] rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-bold text-[#0f172a]">
              Relatório automático
            </h2>
            <p className="text-xs text-[#556070] mt-0.5">
              Resumo pronto para enviar ao responsável{profile.supervisorName ? ` (${profile.supervisorName})` : ''}, baixar em planilha ou salvar em PDF.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={whatsAppHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] px-4 rounded-xl bg-[#15803d] text-white text-xs font-bold hover:bg-[#166534] inline-flex items-center gap-2 whitespace-nowrap"
            >
              <MessageCircle className="w-4 h-4" />
              Enviar no WhatsApp
            </a>
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#e4e7ec] text-xs font-semibold text-[#0f172a] hover:bg-[#f6f7f9] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-4 h-4 text-[#15803d]" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiado!' : 'Copiar texto'}
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#e4e7ec] text-xs font-semibold text-[#0f172a] hover:bg-[#f6f7f9] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              Planilha CSV
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="min-h-[42px] px-3.5 rounded-xl border border-[#e4e7ec] text-xs font-semibold text-[#0f172a] hover:bg-[#f6f7f9] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-4 h-4" />
              Imprimir / PDF
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#e4e7ec]">
          <div className="flex items-center gap-1 p-1 bg-[#f6f7f9] rounded-xl overflow-x-auto">
            {(
              [
                ['sexta', 'Sexta (pgto)'],
                ['semana', '7 dias'],
                ['quinzena', '15 dias'],
                ['mes', 'Este mês'],
                ['tudo', 'Tudo'],
                ['personalizado', 'Período'],
              ] as Array<[PeriodPreset, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setPreset(key)}
                className={`min-h-[36px] px-3 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  preset === key
                    ? 'bg-white text-[#0f172a] shadow-xs'
                    : 'text-[#556070] hover:text-[#0f172a]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#0f172a]">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={onlyPending}
                onChange={(e) => setOnlyPending(e.target.checked)}
                className="w-4 h-4 accent-[#0f2544]"
              />
              Só turnos pendentes
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeGpsLinks}
                onChange={(e) => setIncludeGpsLinks(e.target.checked)}
                className="w-4 h-4 accent-[#0f2544]"
              />
              Incluir links de GPS
            </label>
          </div>
        </div>

        {preset === 'personalizado' && (
          <div className="flex flex-wrap items-center gap-3 pt-2">
            <label className="text-xs font-semibold text-[#556070]">
              De:
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="ml-2 h-9 px-2.5 rounded-lg border border-[#e4e7ec] text-xs font-mono text-[#0f172a]"
              />
            </label>
            <label className="text-xs font-semibold text-[#556070]">
              Até:
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="ml-2 h-9 px-2.5 rounded-lg border border-[#e4e7ec] text-xs font-mono text-[#0f172a]"
              />
            </label>
          </div>
        )}
      </section>

      {/* Split Preview: Printable Document + WhatsApp Text */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-7 print-full">
          <div className="pb-4 border-b border-[#e4e7ec] flex items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-extrabold text-[#0f2544]">
                Demonstrativo de Ponto e Valores
              </h3>
              <p className="text-xs text-[#556070] mt-1">
                {profile.workerName}
                {profile.companyName ? ` · ${profile.companyName}` : ''}
                {profile.supervisorName ? ` · Resp.: ${profile.supervisorName}` : ''}
              </p>
            </div>
            <div className="text-right text-xs text-[#556070]">
              <p className="font-semibold text-[#0f172a]">{periodLabel}</p>
              <p className="mt-0.5 tabular-nums">
                Emitido em {formatDateBR(today)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 py-4 border-b border-[#e4e7ec] text-xs">
            <div>
              <p className="text-[#556070]">Total trabalhado</p>
              <p className="font-mono tabular-nums text-base font-bold text-[#0f172a] mt-0.5">
                {formatBRL(stats.totalExpected)}
              </p>
            </div>
            <div>
              <p className="text-[#556070]">Já recebido</p>
              <p className="font-mono tabular-nums text-base font-bold text-[#15803d] mt-0.5">
                {formatBRL(stats.totalPaid)}
              </p>
            </div>
            <div>
              <p className="text-[#556070]">Falta receber</p>
              <p className="font-mono tabular-nums text-base font-bold text-[#b45309] mt-0.5">
                {formatBRL(stats.totalPending)}
              </p>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            {filteredShifts.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#556070]">
                Nenhum turno encontrado nesse período.
              </p>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#e4e7ec] text-[#556070]">
                    <th className="py-2 pr-2">Data</th>
                    <th className="py-2 px-2">Tipo</th>
                    <th className="py-2 px-2">Horário</th>
                    <th className="py-2 px-2">Prova</th>
                    <th className="py-2 px-2 text-right">Valor</th>
                    <th className="py-2 pl-2 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#e4e7ec]">
                  {filteredShifts.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-2 font-mono tabular-nums whitespace-nowrap">
                        {formatDateShortBR(s.date)}{' '}
                        <span className="font-sans text-[#556070]">{getWeekdayShort(s.date)}</span>
                      </td>
                      <td className="py-2.5 px-2 font-semibold text-[#0f172a]">
                        {SHIFT_TYPE_LABELS[s.shiftType]}
                      </td>
                      <td className="py-2.5 px-2 font-mono tabular-nums text-[#556070] whitespace-nowrap">
                        {formatTimeFromIso(s.clockInAt)}–
                        {s.status === 'closed' ? formatTimeFromIso(s.clockOutAt) : 'aberto'}
                      </td>
                      <td className="py-2.5 px-2 text-[#556070]">
                        {s.entrySource === 'gps' ? 'GPS' : 'Manual'}
                      </td>
                      <td className="py-2.5 px-2 text-right font-mono tabular-nums font-semibold text-[#0f172a]">
                        {formatBRL(s.expectedAmount)}
                      </td>
                      <td
                        className={`py-2.5 pl-2 text-right font-semibold ${
                          s.paymentStatus === 'pago'
                            ? 'text-[#15803d]'
                            : s.paymentStatus === 'parcial'
                            ? 'text-[#b45309]'
                            : 'text-red-700'
                        }`}
                      >
                        {PAYMENT_STATUS_LABELS[s.paymentStatus]}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <p className="mt-4 pt-3 border-t border-[#e4e7ec] text-[11px] text-[#556070] tabular-nums">
            {filteredShifts.length} turno{filteredShifts.length === 1 ? '' : 's'} ·{' '}
            {formatDuration(stats.totalMinutes)} trabalhadas · {stats.gpsCount} com geolocalização registrada.
          </p>
        </section>

        <section className="no-print lg:col-span-5 bg-white border border-[#e4e7ec] rounded-2xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#e4e7ec]">
            <div>
              <h3 className="font-display text-base font-bold text-[#0f172a]">
                Prévia da mensagem
              </h3>
              <p className="text-xs text-[#556070] mt-0.5">
                Texto exato enviado no WhatsApp
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="min-h-[36px] px-3 rounded-lg text-xs font-semibold text-[#0f2544] hover:bg-[#f6f7f9] cursor-pointer"
            >
              {copied ? 'Copiado!' : 'Copiar'}
            </button>
          </div>
          <pre className="mt-3 p-4 rounded-xl bg-[#f6f7f9] text-xs leading-relaxed text-[#0f172a] whitespace-pre-wrap font-sans max-h-[420px] overflow-y-auto">
            {reportText}
          </pre>
        </section>
      </div>
    </div>
  );
}
