import type { Timestamp } from 'firebase/firestore';

export type ShiftStatus = 'open' | 'on_break' | 'closed';
export type ShiftType = 'normal' | 'dobra' | 'domingo' | 'feriado' | 'meia';
export type EntrySource = 'gps' | 'manual';
export type PaymentStatus = 'pendente' | 'parcial' | 'pago';
export type PaymentMethod = 'pix' | 'dinheiro' | 'transferencia' | 'outro';

export interface GeoPointData {
  lat: number;
  lng: number;
  accuracy: number;
  address: string;
}

export interface UserProfile {
  ownerId: string;
  workerName: string;
  companyName: string;
  supervisorName: string;
  supervisorPhone: string;
  regularRate: number;
  sundayRate: number;
  doubleMultiplier: number;
  activeShiftId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkLocation {
  id: string;
  ownerId: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
  radiusMeters: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Shift {
  id: string;
  ownerId: string;
  date: string; // YYYY-MM-DD
  status: ShiftStatus;
  shiftType: ShiftType;
  entrySource: EntrySource;
  siteName: string;
  clockInAt: string; // ISO string
  clockOutAt: string; // ISO string or ''
  breakMinutes: number;
  breakStartedAt: string; // ISO string or ''
  durationMinutes: number;
  expectedAmount: number;
  paidAmount: number;
  paymentStatus: PaymentStatus;
  clockInGeo?: GeoPointData;
  clockOutGeo?: GeoPointData;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Payment {
  id: string;
  ownerId: string;
  amount: number;
  paidDate: string; // YYYY-MM-DD
  method: PaymentMethod;
  referenceLabel: string;
  notes: string;
  linkedShiftIds: string[];
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

// ---- Coordinator & Schedule Grid Types ----
export type AppMode = 'worker' | 'coordinator';
export type SlotStatus = 'agendado' | 'em_turno' | 'concluido' | 'falta' | 'cancelado';

export interface Workspace {
  id: string;
  coordinatorId: string;
  name: string;
  unitName: string;
  defaultRegularRate: number;
  defaultSundayRate: number;
  defaultDoubleMultiplier: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface WorkspaceMember {
  workspaceId: string;
  userId: string;
  role: 'coordinator' | 'worker';
  displayName: string;
  joinedAt?: Timestamp;
}

export interface RosterWorker {
  id: string;
  workspaceId: string;
  coordinatorId: string;
  name: string;
  role: string;
  phone: string;
  defaultRate: number;
  active: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface ScheduleSlot {
  id: string;
  workspaceId: string;
  coordinatorId: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:mm
  endTime: string; // HH:mm
  siteName: string;
  shiftType: ShiftType;
  workerNames: string[];
  workerIds: string[];
  isPairShift: boolean;
  expectedAmount: number;
  status: SlotStatus;
  checkinQrCode: string;
  checkinVerifiedAt: string;
  checkinVerifiedBy: string;
  checkinGeo?: GeoPointData;
  checkoutQrCode: string;
  checkoutVerifiedAt: string;
  checkoutVerifiedBy: string;
  checkoutGeo?: GeoPointData;
  notes: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type AppTab = 'ponto' | 'dias' | 'pagamentos' | 'relatorios' | 'ajustes';

export const SHIFT_TYPE_LABELS: Record<ShiftType, string> = {
  normal: 'Normal',
  dobra: 'Dobra',
  domingo: 'Domingo',
  feriado: 'Feriado',
  meia: 'Meia diária',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pendente: 'Pendente',
  parcial: 'Parcial',
  pago: 'Pago',
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  pix: 'Pix',
  dinheiro: 'Dinheiro',
  transferencia: 'Transferência',
  outro: 'Outro',
};

export const SLOT_STATUS_LABELS: Record<SlotStatus, string> = {
  agendado: 'Agendado',
  em_turno: 'Em turno',
  concluido: 'Concluído',
  falta: 'Falta',
  cancelado: 'Cancelado',
};
