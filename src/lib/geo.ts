import type { GeoPointData, WorkLocation } from '../types';

export interface GeoCaptureResult {
  geo?: GeoPointData;
  error?: string;
}

export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 5000);
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
      lat
    )}&lon=${encodeURIComponent(lng)}&zoom=18&addressdetails=1`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    window.clearTimeout(timeoutId);
    if (!res.ok) return '';
    const data = await res.json();
    const addr = data?.address || {};
    const road = addr.road || addr.pedestrian || addr.footway || '';
    const number = addr.house_number ? `, ${addr.house_number}` : '';
    const neighbourhood = addr.suburb || addr.neighbourhood || addr.quarter || '';
    const city = addr.city || addr.town || addr.village || addr.municipality || '';
    const parts = [road ? `${road}${number}` : '', neighbourhood, city].filter(Boolean);
    const formatted = parts.length > 0 ? parts.join(' - ') : String(data?.display_name || '');
    return formatted.slice(0, 240);
  } catch {
    return '';
  }
}

export function captureCurrentLocation(): Promise<GeoCaptureResult> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({
        error: 'Geolocalização não disponível neste navegador.',
      });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(6));
        const lng = Number(pos.coords.longitude.toFixed(6));
        const accuracy = Math.round(pos.coords.accuracy || 0);
        const address = await reverseGeocode(lat, lng);
        resolve({
          geo: {
            lat,
            lng,
            accuracy,
            address: address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`,
          },
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          resolve({ error: 'Permissão de localização negada. Ative o GPS nas configurações do navegador.' });
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          resolve({ error: 'Sinal de GPS indisponível no momento. Tente novamente em área aberta.' });
        } else if (err.code === err.TIMEOUT) {
          resolve({ error: 'Tempo esgotado ao buscar o GPS. Tente novamente.' });
        } else {
          resolve({ error: 'Não foi possível obter a localização agora.' });
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 12000,
        maximumAge: 15000,
      }
    );
  });
}

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function findNearestLocation(
  geo: GeoPointData | undefined,
  locations: WorkLocation[]
): { location: WorkLocation; distanceMeters: number; withinRadius: boolean } | null {
  if (!geo || locations.length === 0) return null;
  let best: { location: WorkLocation; distanceMeters: number; withinRadius: boolean } | null = null;
  for (const loc of locations) {
    const dist = calculateDistanceMeters(geo.lat, geo.lng, loc.latitude, loc.longitude);
    if (!best || dist < best.distanceMeters) {
      best = {
        location: loc,
        distanceMeters: dist,
        withinRadius: dist <= loc.radiusMeters,
      };
    }
  }
  return best;
}

export function getGoogleMapsUrl(geo: GeoPointData): string {
  return `https://www.google.com/maps?q=${geo.lat},${geo.lng}`;
}
