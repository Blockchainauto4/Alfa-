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
import {
  calculateExpectedAmount,
  computeLiveShiftMinutes,
  toLocalDateKey,
} from './format';
import {
  clampNumber,
  clampText,
  LIMITS,
  sanitizeGeoPoint,
  sanitizePhone,
} from './validation';
import type {
  GeoPointData,
  Payment,
  PaymentMethod,
  PaymentStatus,
  Shift,
  ShiftType,
  UserProfile,
  WorkLocation,
} from '../types';

function computePaymentStatus(expected: number, paid: number): PaymentStatus {
  if (paid <= 0) return 'pendente';
  if (paid + 0.01 >= expected) return 'pago';
  return 'parcial';
}

export async function getOrCreateUserProfile(
  uid: string,
  displayName?: string | null
): Promise<UserProfile> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const defaultProfile: Omit<UserProfile, 'createdAt' | 'updatedAt'> = {
      ownerId: uid,
      workerName: clampText(displayName || 'Trabalhador', LIMITS.workerNameMax) || 'Trabalhador',
      companyName: '',
      supervisorName: '',
      supervisorPhone: '',
      regularRate: 150,
      sundayRate: 220,
      doubleMultiplier: 2,
      activeShiftId: '',
    };
    await setDoc(ref, {
      ...defaultProfile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const createdSnap = await getDoc(ref);
    return createdSnap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserProfileSettings(
  uid: string,
  updates: Pick<
    UserProfile,
    | 'workerName'
    | 'companyName'
    | 'supervisorName'
    | 'supervisorPhone'
    | 'regularRate'
    | 'sundayRate'
    | 'doubleMultiplier'
  >
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    await updateDoc(ref, {
      workerName: clampText(updates.workerName || 'Trabalhador', LIMITS.workerNameMax) || 'Trabalhador',
      companyName: clampText(updates.companyName, LIMITS.companyNameMax),
      supervisorName: clampText(updates.supervisorName, LIMITS.supervisorNameMax),
      supervisorPhone: sanitizePhone(updates.supervisorPhone),
      regularRate: clampNumber(updates.regularRate, 0, LIMITS.rateMax),
      sundayRate: clampNumber(updates.sundayRate, 0, LIMITS.rateMax),
      doubleMultiplier: clampNumber(updates.doubleMultiplier, 1, 5),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserLocations(uid: string): Promise<WorkLocation[]> {
  const path = `users/${uid}/locations`;
  try {
    const q = query(
      collection(db, 'users', uid, 'locations'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<WorkLocation, 'id'>) }))
      .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addWorkLocation(
  uid: string,
  data: { name: string; address: string; latitude: number; longitude: number; radiusMeters: number }
): Promise<string> {
  const path = `users/${uid}/locations`;
  try {
    const ref = doc(collection(db, 'users', uid, 'locations'));
    await setDoc(ref, {
      ownerId: uid,
      name: clampText(data.name || 'Local de trabalho', LIMITS.locationNameMax) || 'Local de trabalho',
      address: clampText(data.address, LIMITS.addressMax),
      latitude: clampNumber(data.latitude, -90, 90),
      longitude: clampNumber(data.longitude, -180, 180),
      radiusMeters: Math.round(clampNumber(data.radiusMeters, 20, 5000)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function removeWorkLocation(uid: string, locationId: string): Promise<void> {
  const path = `users/${uid}/locations/${locationId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'locations', locationId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserShifts(uid: string): Promise<Shift[]> {
  const path = `users/${uid}/shifts`;
  try {
    const q = query(
      collection(db, 'users', uid, 'shifts'),
      where('ownerId', '==', uid),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Shift, 'id'>) }))
      .sort((a, b) => b.date.localeCompare(a.date) || b.clockInAt.localeCompare(a.clockInAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchUserPayments(uid: string): Promise<Payment[]> {
  const path = `users/${uid}/payments`;
  try {
    const q = query(
      collection(db, 'users', uid, 'payments'),
      where('ownerId', '==', uid),
      limit(150)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<Payment, 'id'>) }))
      .sort((a, b) => b.paidDate.localeCompare(a.paidDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function clockInShift(
  uid: string,
  profile: UserProfile,
  params: {
    shiftType: ShiftType;
    siteName: string;
    notes: string;
    geo?: GeoPointData;
  }
): Promise<string> {
  const path = `users/${uid}/shifts`;
  try {
    const now = new Date();
    const shiftRef = doc(collection(db, 'users', uid, 'shifts'));
    const userRef = doc(db, 'users', uid);
    const sanitizedGeo = sanitizeGeoPoint(params.geo);
    const expected = calculateExpectedAmount(params.shiftType, profile);

    const payload: Record<string, unknown> = {
      ownerId: uid,
      date: toLocalDateKey(now),
      status: 'open',
      shiftType: params.shiftType,
      entrySource: sanitizedGeo ? 'gps' : 'manual',
      siteName: clampText(params.siteName, LIMITS.siteNameMax),
      clockInAt: now.toISOString(),
      clockOutAt: '',
      breakMinutes: 0,
      breakStartedAt: '',
      durationMinutes: 0,
      expectedAmount: clampNumber(expected, 0, LIMITS.rateMax),
      paidAmount: 0,
      paymentStatus: 'pendente',
      notes: clampText(params.notes, LIMITS.shiftNotesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (sanitizedGeo) {
      payload.clockInGeo = sanitizedGeo;
    }

    const batch = writeBatch(db);
    batch.set(shiftRef, payload);
    batch.update(userRef, {
      activeShiftId: shiftRef.id,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return shiftRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function toggleBreakShift(uid: string, shift: Shift): Promise<void> {
  const path = `users/${uid}/shifts/${shift.id}`;
  try {
    const ref = doc(db, 'users', uid, 'shifts', shift.id);
    const now = new Date();
    if (shift.status === 'open') {
      await updateDoc(ref, {
        status: 'on_break',
        breakStartedAt: now.toISOString(),
        breakMinutes: clampNumber(shift.breakMinutes || 0, 0, LIMITS.breakMinutesMax),
        updatedAt: serverTimestamp(),
      });
    } else if (shift.status === 'on_break') {
      const startedMs = shift.breakStartedAt ? new Date(shift.breakStartedAt).getTime() : now.getTime();
      const addedMinutes = Number.isNaN(startedMs)
        ? 0
        : Math.max(0, Math.round((now.getTime() - startedMs) / 60000));
      await updateDoc(ref, {
        status: 'open',
        breakStartedAt: '',
        breakMinutes: clampNumber((shift.breakMinutes || 0) + addedMinutes, 0, LIMITS.breakMinutesMax),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function clockOutShift(
  uid: string,
  shift: Shift,
  params: {
    shiftType: ShiftType;
    expectedAmount: number;
    notes: string;
    geo?: GeoPointData;
  }
): Promise<void> {
  const path = `users/${uid}/shifts/${shift.id}`;
  try {
    const now = new Date();
    let finalBreakMinutes = shift.breakMinutes || 0;
    if (shift.status === 'on_break' && shift.breakStartedAt) {
      const breakStartMs = new Date(shift.breakStartedAt).getTime();
      if (!Number.isNaN(breakStartMs)) {
        finalBreakMinutes += Math.max(0, Math.round((now.getTime() - breakStartMs) / 60000));
      }
    }
    const clampedBreak = Math.round(clampNumber(finalBreakMinutes, 0, LIMITS.breakMinutesMax));
    const syntheticShift: Shift = {
      ...shift,
      status: 'closed',
      clockOutAt: now.toISOString(),
      breakMinutes: clampedBreak,
      breakStartedAt: '',
    };
    const durationMinutes = Math.round(
      clampNumber(computeLiveShiftMinutes(syntheticShift, now.getTime()), 0, LIMITS.durationMinutesMax)
    );
    const sanitizedGeo = sanitizeGeoPoint(params.geo);

    const updatePayload: Record<string, unknown> = {
      status: 'closed',
      clockOutAt: now.toISOString(),
      breakStartedAt: '',
      breakMinutes: clampedBreak,
      durationMinutes,
      shiftType: params.shiftType,
      expectedAmount: clampNumber(params.expectedAmount, 0, LIMITS.rateMax),
      notes: clampText(params.notes, LIMITS.shiftNotesMax),
      updatedAt: serverTimestamp(),
    };
    if (sanitizedGeo) {
      updatePayload.clockOutGeo = sanitizedGeo;
    }

    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid, 'shifts', shift.id), updatePayload);
    batch.update(doc(db, 'users', uid), {
      activeShiftId: '',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createManualShift(
  uid: string,
  data: {
    date: string;
    shiftType: ShiftType;
    siteName: string;
    startTime: string; // HH:mm
    endTime: string; // HH:mm
    breakMinutes: number;
    expectedAmount: number;
    paidAmount: number;
    notes: string;
  }
): Promise<string> {
  const path = `users/${uid}/shifts`;
  try {
    const startDate = new Date(`${data.date}T${data.startTime || '08:00'}:00`);
    let endDate = new Date(`${data.date}T${data.endTime || '17:00'}:00`);
    if (endDate.getTime() <= startDate.getTime()) {
      // Shift crossed midnight (common on restaurant/kitchen doubles)
      endDate = new Date(endDate.getTime() + 24 * 60 * 60 * 1000);
    }
    const clampedBreak = Math.round(clampNumber(data.breakMinutes, 0, LIMITS.breakMinutesMax));
    const durationMinutes = Math.round(
      clampNumber(
        Math.max(0, (endDate.getTime() - startDate.getTime()) / 60000 - clampedBreak),
        0,
        LIMITS.durationMinutesMax
      )
    );
    const expected = clampNumber(data.expectedAmount, 0, LIMITS.rateMax);
    const paid = clampNumber(data.paidAmount, 0, expected);
    const ref = doc(collection(db, 'users', uid, 'shifts'));

    await setDoc(ref, {
      ownerId: uid,
      date: data.date,
      status: 'closed',
      shiftType: data.shiftType,
      entrySource: 'manual',
      siteName: clampText(data.siteName, LIMITS.siteNameMax),
      clockInAt: startDate.toISOString(),
      clockOutAt: endDate.toISOString(),
      breakMinutes: clampedBreak,
      breakStartedAt: '',
      durationMinutes,
      expectedAmount: expected,
      paidAmount: paid,
      paymentStatus: computePaymentStatus(expected, paid),
      notes: clampText(data.notes, LIMITS.shiftNotesMax),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateShiftDetails(
  uid: string,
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
): Promise<void> {
  const path = `users/${uid}/shifts/${shift.id}`;
  try {
    const startDate = new Date(`${data.date}T${data.startTime || '08:00'}:00`);
    let endDate = new Date(`${data.date}T${data.endTime || '17:00'}:00`);
    if (endDate.getTime() <= startDate.getTime()) {
      endDate = new Date(endDate.getTime() + 24 * 60 * 60 * 1000);
    }
    const clampedBreak = Math.round(clampNumber(data.breakMinutes, 0, LIMITS.breakMinutesMax));
    const durationMinutes =
      shift.status === 'closed'
        ? Math.round(
            clampNumber(
              Math.max(0, (endDate.getTime() - startDate.getTime()) / 60000 - clampedBreak),
              0,
              LIMITS.durationMinutesMax
            )
          )
        : shift.durationMinutes;
    const expected = clampNumber(data.expectedAmount, 0, LIMITS.rateMax);
    const paid = clampNumber(Math.min(shift.paidAmount || 0, expected), 0, LIMITS.rateMax);

    await updateDoc(doc(db, 'users', uid, 'shifts', shift.id), {
      date: data.date,
      shiftType: data.shiftType,
      siteName: clampText(data.siteName, LIMITS.siteNameMax),
      clockInAt: startDate.toISOString(),
      clockOutAt: shift.status === 'closed' ? endDate.toISOString() : '',
      breakMinutes: clampedBreak,
      durationMinutes,
      expectedAmount: expected,
      paidAmount: paid,
      paymentStatus: computePaymentStatus(expected, paid),
      notes: clampText(data.notes, LIMITS.shiftNotesMax),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteShiftRecord(uid: string, shift: Shift, activeShiftId: string): Promise<void> {
  const path = `users/${uid}/shifts/${shift.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'shifts', shift.id));
    if (activeShiftId === shift.id) {
      batch.update(doc(db, 'users', uid), {
        activeShiftId: '',
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function recordPaymentAndReconcile(
  uid: string,
  allShifts: Shift[],
  data: {
    amount: number;
    paidDate: string;
    method: PaymentMethod;
    referenceLabel: string;
    notes: string;
    linkedShiftIds: string[];
  }
): Promise<string> {
  const path = `users/${uid}/payments`;
  try {
    const amount = clampNumber(data.amount, 0.01, LIMITS.paymentAmountMax);
    const linkedIds = data.linkedShiftIds.slice(0, LIMITS.linkedShiftIdsMax);
    const payRef = doc(collection(db, 'users', uid, 'payments'));

    const batch = writeBatch(db);
    batch.set(payRef, {
      ownerId: uid,
      amount,
      paidDate: data.paidDate,
      method: data.method,
      referenceLabel: clampText(data.referenceLabel, LIMITS.referenceLabelMax),
      notes: clampText(data.notes, LIMITS.paymentNotesMax),
      linkedShiftIds: linkedIds,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Allocate payment amount sequentially across selected shifts (oldest first)
    if (linkedIds.length > 0) {
      let remaining = amount;
      const targets = allShifts
        .filter((s) => linkedIds.includes(s.id))
        .sort((a, b) => a.date.localeCompare(b.date) || a.clockInAt.localeCompare(b.clockInAt));

      for (const s of targets) {
        if (remaining <= 0) break;
        const owed = Math.max(0, s.expectedAmount - (s.paidAmount || 0));
        if (owed <= 0) continue;
        const applied = Math.min(owed, remaining);
        const newPaid = clampNumber((s.paidAmount || 0) + applied, 0, s.expectedAmount);
        remaining = Math.max(0, Number((remaining - applied).toFixed(2)));
        batch.update(doc(db, 'users', uid, 'shifts', s.id), {
          paidAmount: newPaid,
          paymentStatus: computePaymentStatus(s.expectedAmount, newPaid),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
    return payRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePaymentAndRevertShifts(
  uid: string,
  payment: Payment,
  allShifts: Shift[]
): Promise<void> {
  const path = `users/${uid}/payments/${payment.id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'payments', payment.id));

    if (payment.linkedShiftIds.length > 0) {
      let remainingToRevert = payment.amount;
      const targets = allShifts
        .filter((s) => payment.linkedShiftIds.includes(s.id))
        .sort((a, b) => b.date.localeCompare(a.date));

      for (const s of targets) {
        if (remainingToRevert <= 0) break;
        const paid = s.paidAmount || 0;
        if (paid <= 0) continue;
        const revert = Math.min(paid, remainingToRevert);
        const newPaid = clampNumber(paid - revert, 0, s.expectedAmount);
        remainingToRevert = Math.max(0, Number((remainingToRevert - revert).toFixed(2)));
        batch.update(doc(db, 'users', uid, 'shifts', s.id), {
          paidAmount: newPaid,
          paymentStatus: computePaymentStatus(s.expectedAmount, newPaid),
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Explicit user-triggered helper to load a realistic 5-day shift example
 * inspired by cooperative work (including a Sunday paid R$220, Friday pending, and a double shift).
 */
export async function loadSampleWeekScenario(uid: string): Promise<void> {
  const path = `users/${uid}/shifts`;
  try {
    const today = new Date();
    const dateDaysAgo = (days: number) => {
      const d = new Date(today);
      d.setDate(d.getDate() - days);
      return d;
    };

    const batch = writeBatch(db);

    // Update profile rates as an illustrative starting point
    batch.update(doc(db, 'users', uid), {
      workerName: 'Bruno',
      companyName: 'Alfa Cooperativa',
      supervisorName: 'Wildo Souza',
      regularRate: 150,
      sundayRate: 220,
      doubleMultiplier: 2,
      updatedAt: serverTimestamp(),
    });

    const sampleDays: Array<{
      daysAgo: number;
      type: ShiftType;
      site: string;
      startH: string;
      endH: string;
      breakMin: number;
      expected: number;
      paid: number;
      notes: string;
    }> = [
      {
        daysAgo: 5,
        type: 'domingo',
        site: 'Unidade Centro',
        startH: '07:00',
        endH: '16:00',
        breakMin: 60,
        expected: 220,
        paid: 220,
        notes: 'Escala de domingo (quitada via Pix).',
      },
      {
        daysAgo: 4,
        type: 'normal',
        site: 'Unidade Centro',
        startH: '08:00',
        endH: '17:00',
        breakMin: 60,
        expected: 150,
        paid: 0,
        notes: 'Turno regular.',
      },
      {
        daysAgo: 3,
        type: 'normal',
        site: 'Unidade Centro',
        startH: '08:00',
        endH: '17:00',
        breakMin: 60,
        expected: 150,
        paid: 0,
        notes: 'Turno regular.',
      },
      {
        daysAgo: 2,
        type: 'normal',
        site: 'Unidade Centro',
        startH: '08:00',
        endH: '17:00',
        breakMin: 60,
        expected: 150,
        paid: 0,
        notes: 'Confirmar se entrou no fechamento de sexta.',
      },
      {
        daysAgo: 0,
        type: 'dobra',
        site: 'Unidade Centro',
        startH: '07:00',
        endH: '21:00',
        breakMin: 60,
        expected: 300,
        paid: 0,
        notes: 'Dobra realizada (manhã + noite).',
      },
    ];

    let sundayShiftId = '';
    let sundayDateKey = '';

    for (const item of sampleDays) {
      const dt = dateDaysAgo(item.daysAgo);
      const dateKey = toLocalDateKey(dt);
      const startIso = new Date(`${dateKey}T${item.startH}:00`).toISOString();
      const endIso = new Date(`${dateKey}T${item.endH}:00`).toISOString();
      const dur = Math.max(
        0,
        Math.round((new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000 - item.breakMin)
      );
      const ref = doc(collection(db, 'users', uid, 'shifts'));
      if (item.daysAgo === 5) {
        sundayShiftId = ref.id;
        sundayDateKey = dateKey;
      }
      batch.set(ref, {
        ownerId: uid,
        date: dateKey,
        status: 'closed',
        shiftType: item.type,
        entrySource: 'manual',
        siteName: item.site,
        clockInAt: startIso,
        clockOutAt: endIso,
        breakMinutes: item.breakMin,
        breakStartedAt: '',
        durationMinutes: dur,
        expectedAmount: item.expected,
        paidAmount: item.paid,
        paymentStatus: computePaymentStatus(item.expected, item.paid),
        notes: item.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    if (sundayShiftId) {
      const payRef = doc(collection(db, 'users', uid, 'payments'));
      batch.set(payRef, {
        ownerId: uid,
        amount: 220,
        paidDate: sundayDateKey,
        method: 'pix',
        referenceLabel: 'Referente a domingo',
        notes: 'Exemplo: pagamento parcial referente ao turno de domingo.',
        linkedShiftIds: [sundayShiftId],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
