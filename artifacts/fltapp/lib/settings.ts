import { useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const SETTINGS_KEY = 'driver_core_settings';

export type MapApp = 'google' | 'apple' | 'waze';

export interface AppSettings {
  gpsTracking: boolean;
  notifications: boolean;
  hapticFeedback: boolean;
  offlineMode: boolean;
  darkMode: boolean;
  mapApp: MapApp;
  // Minutter i bakgrunden innan appen låser sig automatiskt bakom PIN/biometri.
  autoLockMinutes: number;
  // Sparläge: glesare GPS-uppdateringar och mindre bakgrundsarbete för att spara
  // batteri under långa pass, oavsett aktuell batterinivå.
  powerSaving: boolean;
}

// Tillåtna val för auto-lås-timern (i minuter). Default 5 behåller tidigare beteende.
export const AUTO_LOCK_OPTIONS = [1, 5, 15, 30] as const;
export const DEFAULT_AUTO_LOCK_MINUTES = 5;

export const DEFAULT_SETTINGS: AppSettings = {
  gpsTracking: true,
  notifications: true,
  hapticFeedback: true,
  offlineMode: false,
  darkMode: false,
  mapApp: 'google',
  autoLockMinutes: DEFAULT_AUTO_LOCK_MINUTES,
  powerSaving: false,
};

let globalSettings: AppSettings = { ...DEFAULT_SETTINGS };
let globalLoaded = false;
type Listener = (s: AppSettings) => void;
let listeners: Listener[] = [];

function notify() {
  const snapshot = { ...globalSettings };
  listeners.forEach(fn => fn(snapshot));
}

export async function loadGlobalSettings(): Promise<AppSettings> {
  try {
    const raw = await AsyncStorage.getItem(SETTINGS_KEY);
    if (raw) {
      globalSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch {}
  globalLoaded = true;
  notify();
  return globalSettings;
}

export async function saveGlobalSettings(updated: AppSettings): Promise<void> {
  globalSettings = updated;
  notify();
  try {
    await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(updated));
  } catch {}
}

export function getSettings(): AppSettings {
  return globalSettings;
}

// Lågnivåprenumeration för icke-React-moduler (t.ex. GPS-singletonen) som behöver
// reagera direkt när inställningar ändras, utan att vänta på nästa polling-tick.
export function subscribeSettings(listener: Listener): () => void {
  listeners.push(listener);
  return () => {
    listeners = listeners.filter(l => l !== listener);
  };
}

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(globalSettings);

  useEffect(() => {
    const listener: Listener = (s) => setSettings(s);
    listeners.push(listener);

    if (!globalLoaded) {
      loadGlobalSettings();
    } else {
      setSettings(globalSettings);
    }

    return () => {
      listeners = listeners.filter(l => l !== listener);
    };
  }, []);

  const updateSetting = useCallback(async <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    const updated = { ...globalSettings, [key]: value };
    await saveGlobalSettings(updated);
  }, []);

  return { settings, updateSetting };
}
