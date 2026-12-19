import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
  SHIFT_TYPE_LABELS,
  type Payment,
  type Shift,
  type ShiftType,
  type UserProfile,
} from '../types';
import { getGoogleMapsUrl } from './geo';

const WEEKDAYS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAYS_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

export function formatBRL(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number.isFinite(value) ? value : 0);
}

export function toLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date {
  const [y, m, d] = dateKey.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
}

export function formatDateBR(dateKey: string): string {
  if (!dateKey || dateKey.length < 10) return '--/--/----';
  const [y, m, d] = dateKey.split('-');
  return `${d}/${m}/${y}`;
}

export function formatDateShortBR(dateKey: string): string {
  if (!dateKey || dateKey.length < 10) return '--/--';
  const [, m, d] = dateKey.split('-');
  return `${d}/${m}`;
}

export function getWeekdayShort(dateKey: string): string {
  return WEEKDAYS_SHORT[parseDateKey(dateKey).getDay()] || '';
}

export function getWeekdayFull(dateKey: string): string {
  return WEEKDAYS_FULL[parseDateKey(dateKey).getDay()] || '';
}

/**
 * Payment day is Friday (day index 5).
 * Returns today if today is Friday, otherwise the upcoming Friday.
 */
export function getNextFridayDate(ref: Date = new Date()): Date {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 12, 0, 0);
  const day = d.getDay();
  const delta = (5 - day + 7) % 7;
  d.setDate(d.getDate() + delta);
  return d;
}

export function getDaysUntilNextFriday(ref: Date = new Date()): number {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate(), 12, 0, 0);
  return (5 - d.getDay() + 7) % 7;
}

/**
 * Weekly payment cycle ending on Friday (Saturday -> Friday).
 */
export function getCurrentPayCycle(ref: Date = new Date()): {
  startKey: string;
  endKey: string;
  fridayKey: string;
  daysUntil: number;
  label: string;
  shortCountdown: string;
} {
  const friday = getNextFridayDate(ref);
  const saturday = new Date(friday);
  saturday.setDate(friday.getDate() - 6);
  const startKey = toLocalDateKey(saturday);
  const fridayKey = toLocalDateKey(friday);
  const daysUntil = getDaysUntilNextFriday(ref);
  const shortCountdown =
    daysUntil === 0
      ? 'hoje'
      : daysUntil === 1
      ? 'amanhã'
      : `em ${daysUntil} dias`;

  return {
    startKey,
    endKey: fridayKey,
    fridayKey,
    daysUntil,
    label: `Sáb ${formatDateShortBR(startKey)} a Sex ${formatDateShortBR(fridayKey)}`,
    shortCountdown,
  };
}

export function formatTimeFromIso(iso: string): string {
  if (!iso) return '--:--';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

export function formatDuration(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${h}h${String(m).padStart(2, '0')}`;
}

export function formatStopwatch(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hh = Math.floor(s / 3600);
  const mm = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

export function calculateExpectedAmount(
  shiftType: ShiftType,
  profile: Pick<UserProfile, 'regularRate' | 'sundayRate' | 'doubleMultiplier'>
): number {
  const reg = Number(profile.regularRate) || 0;
  const sun = Number(profile.sundayRate) || reg;
  const mult = Number(profile.doubleMultiplier) || 2;
  switch (shiftType) {
    case 'domingo':
    case 'feriado':
      return Number(sun.toFixed(2));
    case 'dobra':
      return Number((reg * mult).toFixed(2));
    case 'meia':
      return Number((reg * 0.5).toFixed(2));
    default:
      return Number(reg.toFixed(2));
  }
}

export function computeLiveShiftMinutes(shift: Shift, nowMs: number = Date.now()): number {
  const startMs = new Date(shift.clockInAt).getTime();
  if (Number.isNaN(startMs)) return shift.durationMinutes || 0;
  const endMs =
    shift.status === 'closed' && shift.clockOutAt
      ? new Date(shift.clockOutAt).getTime()
      : nowMs;
  const grossMinutes = Math.max(0, (endMs - startMs) / 60000);
  let activeBreak = 0;
  if (shift.status === 'on_break' && shift.breakStartedAt) {
    const breakStartMs = new Date(shift.breakStartedAt).getTime();
    if (!Number.isNaN(breakStartMs)) {
      activeBreak = Math.max(0, (nowMs - breakStartMs) / 60000);
    }
  }
  return Math.max(0, Math.round(grossMinutes - (shift.breakMinutes || 0) - activeBreak));
}

export function buildWhatsAppReportText(params: {
  profile: UserProfile | null;
  shifts: Shift[];
  payments: Payment[];
  periodLabel: string;
  onlyPending?: boolean;
  includeGpsLinks?: boolean;
}): string {
  const { profile, shifts, payments, periodLabel, onlyPending = false, includeGpsLinks = true } =
    params;

  const filteredShifts = [...shifts]
    .filter((s) => (onlyPending ? s.paymentStatus !== 'pago' : true))
    .sort((a, b) => a.date.localeCompare(b.date) || a.clockInAt.localeCompare(b.clockInAt));

  const totalExpected = filteredShifts.reduce((acc, s) => acc + (s.expectedAmount || 0), 0);
  const totalPaidOnShifts = filteredShifts.reduce((acc, s) => acc + (s.paidAmount || 0), 0);
  const totalPending = Math.max(0, totalExpected - totalPaidOnShifts);
  const totalMinutes = filteredShifts.reduce((acc, s) => acc + (s.durationMinutes || 0), 0);
  const totalDoubles = filteredShifts.filter((s) => s.shiftType === 'dobra').length;

  const greetingName = profile?.supervisorName?.trim()
    ? profile.supervisorName.trim().split(' ')[0]
    : 'tudo bem';
  const workerName = profile?.workerName?.trim() || 'Trabalhador';
  const companyLine = profile?.companyName?.trim() ? ` (${profile.companyName.trim()})` : '';

  const lines: string[] = [
    `Olá ${greetingName}, segue o resumo de ponto e valores:`,
    `*${workerName}${companyLine}*`,
    `Período: ${periodLabel}${onlyPending ? ' (somente pendentes)' : ''}`,
    '',
    `*Dias trabalhados (${filteredShifts.length}):*`,
  ];

  if (filteredShifts.length === 0) {
    lines.push('Nenhum turno registrado neste filtro.');
  } else {
    for (const s of filteredShifts) {
      const wd = getWeekdayShort(s.date);
      const dt = formatDateShortBR(s.date);
      const timeRange =
        s.status === 'closed'
          ? `${formatTimeFromIso(s.clockInAt)}–${formatTimeFromIso(s.clockOutAt)}`
          : `${formatTimeFromIso(s.clockInAt)} (em andamento)`;
      const owed = Math.max(0, s.expectedAmount - s.paidAmount);
      const statusTxt =
        s.paymentStatus === 'pago'
          ? 'PAGO'
          : s.paymentStatus === 'parcial'
          ? `PARCIAL (falta ${formatBRL(owed)})`
          : 'PENDENTE';
      const src = s.entrySource === 'gps' ? 'GPS' : 'Manual';
      lines.push(
        `• ${dt} (${wd}) · ${SHIFT_TYPE_LABELS[s.shiftType]} · ${timeRange} · ${formatBRL(
          s.expectedAmount
        )} · ${statusTxt} [${src}]`
      );
      if (s.notes) {
        lines.push(`  Obs: ${s.notes}`);
      }
      if (includeGpsLinks && s.clockInGeo) {
        lines.push(`  Local entrada: ${getGoogleMapsUrl(s.clockInGeo)}`);
      }
    }
  }

  if (!onlyPending && payments.length > 0) {
    lines.push('');
    lines.push('*Pagamentos recebidos no período:*');
    for (const p of [...payments].sort((a, b) => a.paidDate.localeCompare(b.paidDate))) {
      lines.push(
        `• ${formatDateShortBR(p.paidDate)} · ${formatBRL(p.amount)} (${
          PAYMENT_METHOD_LABELS[p.method]
        })${p.referenceLabel ? ` — ${p.referenceLabel}` : ''}`
      );
    }
  }

  lines.push('');
  lines.push('*Resumo:*');
  lines.push(`• Total de turnos: ${filteredShifts.length}${totalDoubles > 0 ? ` (${totalDoubles} dobra${totalDoubles > 1 ? 's' : ''})` : ''}`);
  if (totalMinutes > 0) {
    lines.push(`• Horas registradas: ${formatDuration(totalMinutes)}`);
  }
  lines.push(`• Total trabalhado: ${formatBRL(totalExpected)}`);
  lines.push(`• Já recebido: ${formatBRL(totalPaidOnShifts)}`);
  const cycle = getCurrentPayCycle();
  lines.push(`*• Falta receber: ${formatBRL(totalPending)}*`);
  lines.push(`• Dia de pagamento: Sexta-feira (${formatDateShortBR(cycle.fridayKey)} · ${cycle.shortCountdown})`);
  lines.push('');
  lines.push('Pode confirmar esses valores, por favor?');

  return lines.join('\n');
}

export function buildWhatsAppHref(phone: string, text: string): string {
  const digits = (phone || '').replace(/\D/g, '');
  const withCountry =
    digits.length === 10 || digits.length === 11 ? `55${digits}` : digits;
  const encoded = encodeURIComponent(text);
  return withCountry ? `https://wa.me/${withCountry}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildCsvContent(shifts: Shift[]): string {
  const header = [
    'Data',
    'Dia',
    'Tipo',
    'Local',
    'Entrada',
    'Saida',
    'Intervalo (min)',
    'Duracao',
    'Origem',
    'Lat Entrada',
    'Lng Entrada',
    'Precisao GPS (m)',
    'Valor Diaria (R$)',
    'Valor Pago (R$)',
    'Falta Receber (R$)',
    'Situacao',
    'Observacoes',
  ];

  const escape = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const rows = [...shifts]
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((s) => [
      formatDateBR(s.date),
      getWeekdayFull(s.date),
      SHIFT_TYPE_LABELS[s.shiftType],
      s.siteName || '',
      formatTimeFromIso(s.clockInAt),
      s.status === 'closed' ? formatTimeFromIso(s.clockOutAt) : 'Em aberto',
      s.breakMinutes || 0,
      formatDuration(s.durationMinutes || 0),
      s.entrySource === 'gps' ? 'GPS' : 'Manual',
      s.clockInGeo?.lat ?? '',
      s.clockInGeo?.lng ?? '',
      s.clockInGeo?.accuracy ?? '',
      s.expectedAmount.toFixed(2).replace('.', ','),
      s.paidAmount.toFixed(2).replace('.', ','),
      Math.max(0, s.expectedAmount - s.paidAmount).toFixed(2).replace('.', ','),
      PAYMENT_STATUS_LABELS[s.paymentStatus],
      s.notes || '',
    ]);

  return [header, ...rows].map((row) => row.map(escape).join(';')).join('\r\n');
}

export function downloadFile(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
