import type { GeoPointData } from '../types';

// Exact limits synchronized with firebase-blueprint.json & firestore.rules
export const LIMITS = {
  idMax: 128,
  workerNameMax: 100,
  companyNameMax: 100,
  supervisorNameMax: 100,
  supervisorPhoneMax: 30,
  locationNameMax: 100,
  addressMax: 240,
  siteNameMax: 120,
  referenceLabelMax: 120,
  shiftNotesMax: 500,
  paymentNotesMax: 400,
  linkedShiftIdsMax: 31,
  rateMax: 100000,
  paymentAmountMax: 500000,
  breakMinutesMax: 720,
  durationMinutesMax: 1800,
} as const;

export const ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
export const PHONE_REGEX = /^[0-9+\-\s()]*$/;

export function clampText(value: string, max: number): string {
  return value.trim().slice(0, max);
}

export function sanitizePhone(value: string): string {
  return value.replace(/[^0-9+\-\s()]/g, '').trim().slice(0, LIMITS.supervisorPhoneMax);
}

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value * 100) / 100));
}

export function sanitizeGeoPoint(geo: GeoPointData | undefined): GeoPointData | undefined {
  if (!geo) return undefined;
  const lat = Math.min(90, Math.max(-90, Number(geo.lat)));
  const lng = Math.min(180, Math.max(-180, Number(geo.lng)));
  const accuracy = Math.min(100000, Math.max(0, Math.round(Number(geo.accuracy) || 0)));
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    accuracy,
    address: clampText(geo.address || '', LIMITS.addressMax),
  };
}
