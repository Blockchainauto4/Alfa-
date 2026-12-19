import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { toLocalDateKey } from './format';
import { captureCurrentLocation } from './geo';
import {
  clampNumber,
  clampText,
  LIMITS,
  sanitizeGeoPoint,
  sanitizePhone,
} from './validation';
import type {
  RosterWorker,
  ScheduleSlot,
  ShiftType,
  SlotStatus,
  Workspace,
} from '../types';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomToken(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  }
  return out;
}

export function generateWorkspaceCode(name: string): string {
  const prefix = (name || 'ALFA')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 4) || 'ALFA';
  return `${prefix}-${randomToken(4)}`;
}

export function buildQrPayload(
  kind: 'IN' | 'OUT',
  workspaceId: string,
  slotId: string,
  code: string
): string {
  return `PA|${kind}|${workspaceId}|${slotId}|${code}`;
}

export function parseQrPayload(raw: string): {
  kind?: 'IN' | 'OUT';
  workspaceId?: string;
  slotId?: string;
  code: string;
} {
  const trimmed = raw.trim();
  if (trimmed.startsWith('PA|')) {
    const parts = trimmed.split('|');
    if (parts.length >= 5) {
      const k = parts[1] === 'OUT' ? 'OUT' : parts[1] === 'IN' ? 'IN' : undefined;
      return {
        kind: k,
        workspaceId: parts[2],
        slotId: parts[3],
        code: parts[4].toUpperCase(),
      };
    }
  }
  return { code: trimmed.toUpperCase().replace(/[^A-Z0-9_-]/g, '') };
}

export async function fetchCoordinatorWorkspaces(uid: string): Promise<Workspace[]> {
  const path = 'workspaces';
  try {
    const q = query(
      collection(db, 'workspaces'),
      where('coordinatorId', '==', uid),
      limit(20)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Workspace, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchWorkspaceById(workspaceId: string): Promise<Workspace | null> {
  const cleanId = workspaceId.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanId) return null;
  const path = `workspaces/${cleanId}`;
  try {
    const snap = await getDoc(doc(db, 'workspaces', cleanId));
    if (!snap.exists()) return null;
    return { id: snap.id, ...(snap.data() as Omit<Workspace, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createWorkspace(
  uid: string,
  displayName: string,
  data: {
    name: string;
    unitName: string;
    defaultRegularRate: number;
    defaultSundayRate: number;
    defaultDoubleMultiplier: number;
  }
): Promise<Workspace> {
  const workspaceId = generateWorkspaceCode(data.name);
  const path = `workspaces/${workspaceId}`;
  try {
    const wsRef = doc(db, 'workspaces', workspaceId);
    const memberRef = doc(db, 'workspaces', workspaceId, 'members', uid);
    const wsPayload = {
      coordinatorId: uid,
      name: clampText(data.name || 'Alfa Cooperativa', LIMITS.companyNameMax) || 'Alfa Cooperativa',
      unitName: clampText(data.unitName, LIMITS.companyNameMax),
      defaultRegularRate: clampNumber(data.defaultRegularRate, 0, LIMITS.rateMax),
      defaultSundayRate: clampNumber(data.defaultSundayRate, 0, LIMITS.rateMax),
      defaultDoubleMultiplier: clampNumber(data.defaultDoubleMultiplier, 1, 5),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    const memberPayload = {
      workspaceId,
      userId: uid,
      role: 'coordinator' as const,
      displayName: clampText(displayName || 'Coordenador', LIMITS.workerNameMax) || 'Coordenador',
      joinedAt: serverTimestamp(),
    };

    await setDoc(wsRef, wsPayload);
    await setDoc(memberRef, memberPayload);

    const snap = await getDoc(wsRef);
    return { id: snap.id, ...(snap.data() as Omit<Workspace, 'id'>) };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinWorkspaceByCode(
  uid: string,
  displayName: string,
  code: string
): Promise<{ workspace: Workspace | null; error?: string }> {
  const cleanId = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleanId) return { workspace: null, error: 'Digite o código da unidade.' };
  const path = `workspaces/${cleanId}/members/${uid}`;
  try {
    const ws = await fetchWorkspaceById(cleanId);
    if (!ws) {
      return { workspace: null, error: 'Unidade não encontrada. Confira o código com o coordenador.' };
    }
    const memberRef = doc(db, 'workspaces', cleanId, 'members', uid);
    const existingMember = await getDoc(memberRef);
    if (!existingMember.exists()) {
      await setDoc(memberRef, {
        workspaceId: cleanId,
        userId: uid,
        role: ws.coordinatorId === uid ? 'coordinator' : 'worker',
        displayName: clampText(displayName || 'Trabalhador', LIMITS.workerNameMax) || 'Trabalhador',
        joinedAt: serverTimestamp(),
      });
    }
    return { workspace: ws };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchRoster(uid: string, workspaceId: string): Promise<RosterWorker[]> {
  const path = `workspaces/${workspaceId}/roster`;
  try {
    const q = query(
      collection(db, 'workspaces', workspaceId, 'roster'),
      where('coordinatorId', '==', uid),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<RosterWorker, 'id'>) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addRosterWorker(
  uid: string,
  workspaceId: string,
  data: { name: string; role: string; phone: string; defaultRate: number }
): Promise<string> {
  const path = `workspaces/${workspaceId}/roster`;
  try {
    const ref = doc(collection(db, 'workspaces', workspaceId, 'roster'));
    await setDoc(ref, {
      workspaceId,
      coordinatorId: uid,
      name: clampText(data.name, LIMITS.workerNameMax),
      role: clampText(data.role, 60),
      phone: sanitizePhone(data.phone),
      defaultRate: clampNumber(data.defaultRate, 0, LIMITS.rateMax),
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRosterWorker(
  workspaceId: string,
  workerId: string,
  data: { name: string; role: string; phone: string; defaultRate: number; active: boolean }
): Promise<void> {
  const path = `workspaces/${workspaceId}/roster/${workerId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'roster', workerId), {
      name: clampText(data.name, LIMITS.workerNameMax),
      role: clampText(data.role, 60),
      phone: sanitizePhone(data.phone),
      defaultRate: clampNumber(data.defaultRate, 0, LIMITS.rateMax),
      active: Boolean(data.active),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRosterWorker(workspaceId: string, workerId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/roster/${workerId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'roster', workerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchScheduleSlots(workspaceId: string): Promise<ScheduleSlot[]> {
  const path = `workspaces/${workspaceId}/scheduleSlots`;
  try {
    const q = query(
      collection(db, 'workspaces', workspaceId, 'scheduleSlots'),
      where('workspaceId', '==', workspaceId),
      limit(250)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<ScheduleSlot, 'id'>) }))
      .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createScheduleSlot(
  uid: string,
  workspaceId: string,
  data: {
    date: string;
    startTime: string;
    endTime: string;
    siteName: string;
    shiftType: ShiftType;
    workerNames: string[];
    workerIds: string[];
    isPairShift: boolean;
    expectedAmount: number;
    notes: string;
  }
): Promise<string> {
  const path = `workspaces/${workspaceId}/scheduleSlots`;
  try {
    const ref = doc(collection(db, 'workspaces', workspaceId, 'scheduleSlots'));
    const cleanNames = data.workerNames
      .map((n) => clampText(n, LIMITS.workerNameMax))
      .filter(Boolean)
      .slice(0, 6);
    const cleanIds = data.workerIds.filter(Boolean).slice(0, 6);

    await setDoc(ref, {
      workspaceId,
      coordinatorId: uid,
      date: data.date,
      startTime: data.startTime,
      endTime: data.endTime,
      siteName: clampText(data.siteName, LIMITS.siteNameMax),
      shiftType: data.shiftType,
      workerNames: cleanNames.length > 0 ? cleanNames : ['Sem nome'],
      workerIds: cleanIds,
      isPairShift: Boolean(data.isPairShift || cleanNames.length >= 2),
      expectedAmount: clampNumber(data.expectedAmount, 0, LIMITS.rateMax),
      status: 'agendado' as SlotStatus,
      checkinQrCode: `IN-${randomToken(5)}`,
      checkinVerifiedAt: '',
      checkinVerifiedBy: '',
      checkoutQrCode: `OUT-${randomToken(5)}`,
      checkoutVerifiedAt: '',
      checkoutVerifiedBy: '',
      notes: clampText(data.notes, 400),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateScheduleSlot(
  workspaceId: string,
  slotId: string,
  data: {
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
  }
): Promise<void> {
  const path = `workspaces/${workspaceId}/scheduleSlots/${slotId}`;
  try {
    const cleanNames = data.workerNames
      .map((n) => clampText(n, LIMITS.workerNameMax))
      .filter(Boolean)
      .slice(0, 6);
    const cleanIds = data.workerIds.filter(Boolean).slice(0, 6);

    await updateDoc(doc(db, 'workspaces', workspaceId, 'scheduleSlots', slotId), {
      date: data.date,
      startTime: data.startTime,
      endTime: data.endTime,
      siteName: clampText(data.siteName, LIMITS.siteNameMax),
      shiftType: data.shiftType,
      workerNames: cleanNames.length > 0 ? cleanNames : ['Sem nome'],
      workerIds: cleanIds,
      isPairShift: Boolean(data.isPairShift || cleanNames.length >= 2),
      expectedAmount: clampNumber(data.expectedAmount, 0, LIMITS.rateMax),
      status: data.status,
      notes: clampText(data.notes, 400),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteScheduleSlot(workspaceId: string, slotId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/scheduleSlots/${slotId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'scheduleSlots', slotId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface QrVerificationResult {
  ok: boolean;
  action?: 'checkin' | 'checkout';
  slot?: ScheduleSlot;
  message: string;
}

export async function verifySlotQrCode(params: {
  uid: string;
  workspaceId: string;
  slots: ScheduleSlot[];
  rawPayload: string;
  captureGps?: boolean;
}): Promise<QrVerificationResult> {
  const { uid, workspaceId, slots, rawPayload, captureGps = true } = params;
  const parsed = parseQrPayload(rawPayload);

  if (parsed.workspaceId && parsed.workspaceId !== workspaceId) {
    return {
      ok: false,
      message: `Este QR Code pertence a outra unidade (${parsed.workspaceId}).`,
    };
  }

  let matched: ScheduleSlot | undefined;
  let action: 'checkin' | 'checkout' | undefined;

  if (parsed.slotId) {
    matched = slots.find((s) => s.id === parsed.slotId);
  }
  if (!matched) {
    matched = slots.find(
      (s) => s.checkinQrCode.toUpperCase() === parsed.code || s.checkoutQrCode.toUpperCase() === parsed.code
    );
  }

  if (!matched) {
    return {
      ok: false,
      message: 'QR Code não encontrado na grade desta unidade.',
    };
  }

  if (matched.checkinQrCode.toUpperCase() === parsed.code || parsed.kind === 'IN') {
    if (matched.checkinQrCode.toUpperCase() !== parsed.code) {
      return { ok: false, message: 'Token de entrada inválido para este turno.' };
    }
    action = 'checkin';
  } else if (matched.checkoutQrCode.toUpperCase() === parsed.code || parsed.kind === 'OUT') {
    if (matched.checkoutQrCode.toUpperCase() !== parsed.code) {
      return { ok: false, message: 'Token de fechamento inválido para este turno.' };
    }
    action = 'checkout';
  } else {
    return { ok: false, message: 'Código QR inválido.' };
  }

  if (action === 'checkin' && matched.status === 'concluido') {
    return { ok: false, message: 'Este turno já foi concluído e fechado anteriormente.' };
  }
  if (action === 'checkin' && matched.status === 'em_turno') {
    return {
      ok: false,
      message: `Entrada já confirmada para ${matched.workerNames.join(' + ')}. Use o QR de Fechamento ao finalizar.`,
    };
  }
  if (action === 'checkout' && matched.status === 'concluido') {
    return {
      ok: false,
      message: `Fechamento já confirmado anteriormente para ${matched.workerNames.join(' + ')}.`,
    };
  }
  if (action === 'checkout' && matched.status === 'agendado') {
    return {
      ok: false,
      message: 'A entrada ainda não foi verificada por QR Code. Confirme a entrada primeiro.',
    };
  }

  const geoRes = captureGps ? await captureCurrentLocation() : {};
  const sanitizedGeo = sanitizeGeoPoint(geoRes.geo);
  const nowIso = new Date().toISOString();
  const path = `workspaces/${workspaceId}/scheduleSlots/${matched.id}`;

  try {
    const payload: Record<string, unknown> =
      action === 'checkin'
        ? {
            status: 'em_turno' as SlotStatus,
            checkinVerifiedAt: nowIso,
            checkinVerifiedBy: uid,
            updatedAt: serverTimestamp(),
          }
        : {
            status: 'concluido' as SlotStatus,
            checkoutVerifiedAt: nowIso,
            checkoutVerifiedBy: uid,
            updatedAt: serverTimestamp(),
          };
    if (sanitizedGeo) {
      payload[action === 'checkin' ? 'checkinGeo' : 'checkoutGeo'] = sanitizedGeo;
    }

    await updateDoc(doc(db, 'workspaces', workspaceId, 'scheduleSlots', matched.id), payload);
    return {
      ok: true,
      action,
      slot: matched,
      message:
        action === 'checkin'
          ? `Entrada verificada com sucesso para ${matched.workerNames.join(' + ')}!`
          : `Fechamento de turno confirmado para ${matched.workerNames.join(' + ')}!`,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadSampleCoordinatorGrade(uid: string, workspaceId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/scheduleSlots`;
  try {
    const batch = writeBatch(db);
    const workers = [
      { name: 'Bruno', role: 'Cozinha', phone: '', defaultRate: 150 },
      { name: 'Lucas', role: 'Apoio', phone: '', defaultRate: 150 },
      { name: 'Mariana', role: 'Salão', phone: '', defaultRate: 150 },
      { name: 'Carlos', role: 'Cozinha', phone: '', defaultRate: 150 },
    ];
    const workerIds: string[] = [];
    for (const w of workers) {
      const wRef = doc(collection(db, 'workspaces', workspaceId, 'roster'));
      workerIds.push(wRef.id);
      batch.set(wRef, {
        workspaceId,
        coordinatorId: uid,
        name: w.name,
        role: w.role,
        phone: w.phone,
        defaultRate: w.defaultRate,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const base = new Date();
    const dayKey = (offset: number) => {
      const d = new Date(base);
      d.setDate(d.getDate() + offset);
      return toLocalDateKey(d);
    };

    const slots: Array<{
      offset: number;
      start: string;
      end: string;
      site: string;
      type: ShiftType;
      idx: number[];
      pair: boolean;
      amount: number;
      notes: string;
    }> = [
      {
        offset: 0,
        start: '07:00',
        end: '15:00',
        site: 'Unidade Centro',
        type: 'normal',
        idx: [0, 1],
        pair: true,
        amount: 150,
        notes: 'Dupla manhã — conferir chegada por QR.',
      },
      {
        offset: 0,
        start: '15:00',
        end: '23:00',
        site: 'Unidade Centro',
        type: 'dobra',
        idx: [0],
        pair: false,
        amount: 300,
        notes: 'Dobra autorizada pelo coordenador.',
      },
      {
        offset: 1,
        start: '08:00',
        end: '17:00',
        site: 'Unidade Centro',
        type: 'normal',
        idx: [2, 3],
        pair: true,
        amount: 150,
        notes: 'Dupla salão + cozinha.',
      },
      {
        offset: 2,
        start: '07:00',
        end: '16:00',
        site: 'Unidade Centro',
        type: 'domingo',
        idx: [0, 2],
        pair: true,
        amount: 220,
        notes: 'Escala de domingo (diária especial).',
      },
    ];

    for (const item of slots) {
      const sRef = doc(collection(db, 'workspaces', workspaceId, 'scheduleSlots'));
      batch.set(sRef, {
        workspaceId,
        coordinatorId: uid,
        date: dayKey(item.offset),
        startTime: item.start,
        endTime: item.end,
        siteName: item.site,
        shiftType: item.type,
        workerNames: item.idx.map((i) => workers[i].name),
        workerIds: item.idx.map((i) => workerIds[i]),
        isPairShift: item.pair,
        expectedAmount: item.amount,
        status: 'agendado' as SlotStatus,
        checkinQrCode: `IN-${randomToken(5)}`,
        checkinVerifiedAt: '',
        checkinVerifiedBy: '',
        checkoutQrCode: `OUT-${randomToken(5)}`,
        checkoutVerifiedAt: '',
        checkoutVerifiedBy: '',
        notes: item.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
