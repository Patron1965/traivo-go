import { useEffect, useRef, useState, useCallback } from 'react';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { apiRequest } from '../lib/query-client';
import { triggerNotification, NotificationFeedbackType } from '../lib/haptics';
import { getSettings, subscribeSettings } from '../lib/settings';
import type { GpsPosition } from '../types';

const GPS_INTERVAL_MOVING = 15000;
const GPS_INTERVAL_IDLE = 60000;
// Battery-adaptive tiers (spec §7): when the device is discharging and the
// battery runs low we stretch the polling interval to preserve charge over a
// long shift. Charging devices always use the normal cadence.
const GPS_INTERVAL_MOVING_LOW = 30000;
const GPS_INTERVAL_IDLE_LOW = 120000;
const GPS_INTERVAL_MOVING_CRITICAL = 60000;
const GPS_INTERVAL_IDLE_CRITICAL = 300000;
const BATTERY_LOW_THRESHOLD = 0.2;
const BATTERY_CRITICAL_THRESHOLD = 0.1;
const SPEED_THRESHOLD = 2;
const GPS_ENABLED_KEY = '@gps_tracking_enabled';
// POSITION_BUFFER_KEY/MAX_BUFFER_SIZE/MAX_SEND_RETRIES samt buffert- och
// sändhjälparna nedan exporteras enbart som testsömmar för enhetstesterna
// (utils kring offline-buffring av GPS-positioner). Appkoden använder dem via
// modulens interna anrop — exporten ändrar inget beteende.
export const POSITION_BUFFER_KEY = '@gps_position_buffer';
export const MAX_BUFFER_SIZE = 100;
export const MAX_SEND_RETRIES = 2;
const RETRY_DELAY_MS = 3000;
const GEOFENCE_RADIUS_METERS = 100;

type TrackingStatus = 'idle' | 'traveling' | 'on_site' | 'offline';
type Listener = (state: GpsState) => void;
type GeofenceCallback = (orderId: string, address: string) => void;

function haversineDistanceMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface NextOrderGeofence {
  orderId: string;
  lat: number;
  lng: number;
  address: string;
}

let geofenceListeners: GeofenceCallback[] = [];
let globalNextOrderGeofence: NextOrderGeofence | null = null;
let geofenceTriggeredOrderId: string | null = null;

export function subscribeGeofenceArrival(cb: GeofenceCallback): () => void {
  geofenceListeners.push(cb);
  return () => {
    geofenceListeners = geofenceListeners.filter(l => l !== cb);
  };
}

function checkGeofenceArrival(position: GpsPosition) {
  if (!globalNextOrderGeofence) return;
  const { orderId, lat, lng, address } = globalNextOrderGeofence;
  if (geofenceTriggeredOrderId === orderId) return;
  const dist = haversineDistanceMeters(position.latitude, position.longitude, lat, lng);
  if (dist <= GEOFENCE_RADIUS_METERS) {
    geofenceTriggeredOrderId = orderId;
    if (Platform.OS !== 'web') {
      triggerNotification(NotificationFeedbackType.Success).catch(() => {});
    }
    for (const cb of geofenceListeners) {
      try { cb(orderId, address); } catch {}
    }
  }
}

interface GpsState {
  isTracking: boolean;
  currentPosition: GpsPosition | null;
  trackingStatus: TrackingStatus;
  permissionGranted: boolean;
  batteryLevel: number | null;
  batteryCharging: boolean;
  lowBattery: boolean;
}

let globalState: GpsState = {
  isTracking: false,
  currentPosition: null,
  trackingStatus: 'idle',
  permissionGranted: false,
  batteryLevel: null,
  batteryCharging: true,
  lowBattery: false,
};
let globalIntervalId: ReturnType<typeof setInterval> | null = null;
let globalListeners: Listener[] = [];
let globalActiveCount = 0;
let currentInterval = GPS_INTERVAL_MOVING;
let globalCurrentOrderId: string | null = null;
// Speglar inställningen `powerSaving`. När den är på tvingar vi fram den glesa
// LOW-kadensen oavsett batterinivå (kritiskt batteri vinner fortfarande).
let globalPowerSaving = false;
let settingsUnsub: (() => void) | null = null;
// Senast observerade rörelsestatus, så att en sparläges-växling kan räkna om
// kadensen mot rätt rörelse-tier utan att vänta på nästa GPS-tick.
let globalLastMoving = false;

function notifyListeners() {
  const snapshot = { ...globalState };
  for (const listener of globalListeners) {
    listener(snapshot);
  }
}

function updateGlobalState(partial: Partial<GpsState>) {
  globalState = { ...globalState, ...partial };
  notifyListeners();
}

async function requestPermissionGlobal(): Promise<boolean> {
  if (Platform.OS === 'web') {
    try {
      const result = await navigator.permissions.query({ name: 'geolocation' });
      if (result.state === 'granted' || result.state === 'prompt') {
        updateGlobalState({ permissionGranted: true });
        return true;
      }
      console.warn('[GPS] Web geolocation permission denied');
      return false;
    } catch (err) {
      console.warn('[GPS] Web permission query failed, assuming available:', err);
      updateGlobalState({ permissionGranted: true });
      return true;
    }
  }

  try {
    const Location = await import('expo-location');
    const { status } = await Location.requestForegroundPermissionsAsync();
    const granted = status === 'granted';
    updateGlobalState({ permissionGranted: granted });
    if (!granted) {
      console.warn('[GPS] Location permission not granted, status:', status);
    }
    return granted;
  } catch (err) {
    console.error('[GPS] Failed to request location permission:', err);
    return false;
  }
}

async function getCurrentPositionGlobal(): Promise<GpsPosition | null> {
  if (Platform.OS === 'web') {
    return new Promise((resolve) => {
      if (!navigator.geolocation) {
        resolve(null);
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const gps: GpsPosition = {
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracy: pos.coords.accuracy ?? 0,
            speed: pos.coords.speed ?? undefined,
            heading: pos.coords.heading ?? undefined,
            timestamp: pos.timestamp,
          };
          updateGlobalState({ currentPosition: gps });
          resolve(gps);
        },
        (err) => {
          console.warn('[GPS] Web getCurrentPosition failed:', err.message);
          resolve(null);
        },
        { enableHighAccuracy: true, timeout: 10000 }
      );
    });
  }

  try {
    const Location = await import('expo-location');
    const loc = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.Balanced,
    });
    const gps: GpsPosition = {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      accuracy: loc.coords.accuracy ?? 0,
      speed: loc.coords.speed || undefined,
      heading: loc.coords.heading || undefined,
      timestamp: loc.timestamp,
    };
    updateGlobalState({ currentPosition: gps });
    return gps;
  } catch (err) {
    console.error('[GPS] Failed to get current position:', err);
    return null;
  }
}

export async function bufferPosition(position: GpsPosition) {
  try {
    const raw = await AsyncStorage.getItem(POSITION_BUFFER_KEY);
    const buffer: GpsPosition[] = raw ? JSON.parse(raw) : [];
    buffer.push(position);
    const trimmed = buffer.slice(-MAX_BUFFER_SIZE);
    await AsyncStorage.setItem(POSITION_BUFFER_KEY, JSON.stringify(trimmed));
  } catch {}
}

export async function flushPositionBuffer() {
  try {
    const raw = await AsyncStorage.getItem(POSITION_BUFFER_KEY);
    if (!raw) return;
    const buffer: GpsPosition[] = JSON.parse(raw);
    if (buffer.length === 0) return;
    for (const position of buffer) {
      await apiRequest('POST', '/api/mobile/position', {
        latitude: position.latitude,
        longitude: position.longitude,
        speed: position.speed,
        heading: position.heading,
        accuracy: position.accuracy,
        trackingStatus: globalState.trackingStatus || 'active',
        currentOrderId: globalCurrentOrderId,
        lastPositionUpdate: position.timestamp
          ? new Date(position.timestamp).toISOString()
          : new Date().toISOString(),
      });
    }
    await AsyncStorage.removeItem(POSITION_BUFFER_KEY);
  } catch {}
}

export async function sendPositionGlobal(position: GpsPosition, retries = MAX_SEND_RETRIES) {
  try {
    await apiRequest('POST', '/api/mobile/position', {
      latitude: position.latitude,
      longitude: position.longitude,
      speed: position.speed,
      heading: position.heading,
      accuracy: position.accuracy,
      trackingStatus: globalState.trackingStatus || 'active',
      currentOrderId: globalCurrentOrderId,
      lastPositionUpdate: new Date().toISOString(),
    });
    await flushPositionBuffer();
  } catch (err) {
    console.error('[GPS] Failed to send position:', err);
    if (retries > 0) {
      console.warn(`[GPS] Retrying position send (${retries} attempts left)...`);
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
      return sendPositionGlobal(position, retries - 1);
    }
    console.error('[GPS] All retries exhausted — buffering position');
    await bufferPosition(position);
  }
}

async function getBatteryInfoGlobal(): Promise<{ level: number | null; charging: boolean }> {
  try {
    if (Platform.OS === 'web') {
      const nav: any = typeof navigator !== 'undefined' ? navigator : null;
      if (nav && typeof nav.getBattery === 'function') {
        const b = await nav.getBattery();
        return { level: typeof b.level === 'number' ? b.level : null, charging: !!b.charging };
      }
      return { level: null, charging: true };
    }
    const Battery = await import('expo-battery');
    const level = await Battery.getBatteryLevelAsync();
    const batteryState = await Battery.getBatteryStateAsync();
    const charging =
      batteryState === Battery.BatteryState.CHARGING || batteryState === Battery.BatteryState.FULL;
    return { level: level >= 0 ? level : null, charging };
  } catch {
    // Battery API unavailable (web without support, missing module) — assume
    // healthy so GPS cadence falls back to motion-only adaptivity.
    return { level: null, charging: true };
  }
}

function isLowBattery(level: number | null, charging: boolean): boolean {
  return level != null && !charging && level <= BATTERY_LOW_THRESHOLD;
}

function computeInterval(
  isMoving: boolean,
  level: number | null,
  charging: boolean,
  powerSaving: boolean,
): number {
  const critical = level != null && !charging && level <= BATTERY_CRITICAL_THRESHOLD;
  if (critical) return isMoving ? GPS_INTERVAL_MOVING_CRITICAL : GPS_INTERVAL_IDLE_CRITICAL;
  // Sparläget tvingar fram den glesa LOW-kadensen även med fullt batteri.
  if (powerSaving || isLowBattery(level, charging)) {
    return isMoving ? GPS_INTERVAL_MOVING_LOW : GPS_INTERVAL_IDLE_LOW;
  }
  return isMoving ? GPS_INTERVAL_MOVING : GPS_INTERVAL_IDLE;
}

function applyBatteryReading(level: number | null, charging: boolean) {
  const low = isLowBattery(level, charging);
  // Warn once on each fresh transition into low battery while tracking.
  if (low && !globalState.lowBattery && globalState.isTracking && Platform.OS !== 'web') {
    triggerNotification(NotificationFeedbackType.Warning).catch(() => {});
  }
  updateGlobalState({ batteryLevel: level, batteryCharging: charging, lowBattery: low });
}

async function startTrackingGlobal() {
  if (globalState.isTracking) return;

  const hasPermission = await requestPermissionGlobal();
  if (!hasPermission) {
    console.warn('[GPS] Cannot start tracking: permission not granted');
    return;
  }

  updateGlobalState({ isTracking: true, trackingStatus: 'traveling' });
  await AsyncStorage.setItem(GPS_ENABLED_KEY, 'true');

  const pos = await getCurrentPositionGlobal();
  if (pos) sendPositionGlobal(pos);

  const initialBattery = await getBatteryInfoGlobal();
  applyBatteryReading(initialBattery.level, initialBattery.charging);
  globalPowerSaving = getSettings().powerSaving;
  // Start at the moving cadence so a driver who begins tracking already in
  // motion gets a fast first fix; the tick below relaxes it when stationary.
  currentInterval = computeInterval(true, initialBattery.level, initialBattery.charging, globalPowerSaving);

  const startInterval = () => {
    if (globalIntervalId) clearInterval(globalIntervalId);
    globalIntervalId = setInterval(async () => {
      const p = await getCurrentPositionGlobal();
      if (p) {
        sendPositionGlobal(p);
        checkGeofenceArrival(p);
        const battery = await getBatteryInfoGlobal();
        applyBatteryReading(battery.level, battery.charging);
        const isMoving = (p.speed || 0) > SPEED_THRESHOLD;
        globalLastMoving = isMoving;
        const desiredInterval = computeInterval(isMoving, battery.level, battery.charging, globalPowerSaving);
        if (desiredInterval !== currentInterval) {
          currentInterval = desiredInterval;
          startInterval();
        }
      }
    }, currentInterval);
  };

  // Starta i moving-tier (currentInterval = GPS_INTERVAL_MOVING) så att en tidig
  // sparlägesväxling, innan första GPS-ticken hunnit mäta hastighet, räknar om
  // mot rätt rörelse-tier istället för att felaktigt anta stillastående.
  globalLastMoving = true;
  startInterval();

  // Reagera direkt när användaren slår av/på sparläget istället för att vänta
  // på nästa GPS-tick (som kan dröja upp till 5 min vid kritiskt batteri).
  if (!settingsUnsub) {
    settingsUnsub = subscribeSettings((s) => {
      if (s.powerSaving === globalPowerSaving) return;
      globalPowerSaving = s.powerSaving;
      if (!globalState.isTracking) return;
      const desiredInterval = computeInterval(
        globalLastMoving,
        globalState.batteryLevel,
        globalState.batteryCharging,
        globalPowerSaving,
      );
      if (desiredInterval !== currentInterval) {
        currentInterval = desiredInterval;
        startInterval();
      }
    });
  }
}

async function stopTrackingGlobal() {
  updateGlobalState({ isTracking: false, trackingStatus: 'idle', lowBattery: false });
  await AsyncStorage.setItem(GPS_ENABLED_KEY, 'false');

  if (globalIntervalId) {
    clearInterval(globalIntervalId);
    globalIntervalId = null;
  }
}

export function useGpsTracking() {
  const [state, setState] = useState<GpsState>(globalState);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    const listener: Listener = (newState) => {
      if (mountedRef.current) setState(newState);
    };

    if (!globalListeners.includes(listener)) {
      globalListeners.push(listener);
    }

    globalActiveCount++;

    if (globalActiveCount === 1) {
      (async () => {
        const stored = await AsyncStorage.getItem(GPS_ENABLED_KEY);
        if (stored === 'true' && !globalState.isTracking) {
          startTrackingGlobal();
        }
      })();
    }

    return () => {
      mountedRef.current = false;
      globalListeners = globalListeners.filter((l) => l !== listener);
      globalActiveCount--;
    };
  }, []);

  const startTracking = useCallback(() => startTrackingGlobal(), []);
  const stopTracking = useCallback(() => stopTrackingGlobal(), []);
  const requestPermission = useCallback(() => requestPermissionGlobal(), []);
  const getCurrentPosition = useCallback(() => getCurrentPositionGlobal(), []);
  const updateTrackingStatus = useCallback((status: TrackingStatus) => {
    updateGlobalState({ trackingStatus: status });
  }, []);
  const setCurrentOrderId = useCallback((orderId: string | null) => {
    globalCurrentOrderId = orderId;
  }, []);
  const setNextOrderGeofence = useCallback((geofence: NextOrderGeofence | null) => {
    if (!geofence) {
      globalNextOrderGeofence = null;
      return;
    }
    if (globalNextOrderGeofence?.orderId !== geofence.orderId) {
      geofenceTriggeredOrderId = null;
    }
    globalNextOrderGeofence = geofence;
  }, []);

  return {
    isTracking: state.isTracking,
    currentPosition: state.currentPosition,
    trackingStatus: state.trackingStatus,
    permissionGranted: state.permissionGranted,
    batteryLevel: state.batteryLevel,
    batteryCharging: state.batteryCharging,
    lowBattery: state.lowBattery,
    startTracking,
    stopTracking,
    requestPermission,
    getCurrentPosition,
    updateTrackingStatus,
    setCurrentOrderId,
    setNextOrderGeofence,
  };
}
