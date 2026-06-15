import type { Order, WeatherData } from '../types';

// Kontextmedvetna knuffar ("nudges") på hemskärmen. Varje compute-funktion är ren
// och returnerar antingen null eller en ContextNudge med en stabil `key` som
// används för avfärdning (så att samma knuff inte dyker upp igen samma dag/order).

export type ContextNudgeType = 'shiftStart' | 'lastTask' | 'weatherPhoto' | 'nearNextOrder';

export interface ContextNudge {
  type: ContextNudgeType;
  key: string;
  title: string;
  body: string;
  orderId?: string;
}

const DONE_STATUSES = new Set(['completed', 'utford', 'avslutad', 'fakturerad', 'cancelled']);
const TERMINAL_STATUSES = new Set([
  'completed', 'utford', 'avslutad', 'fakturerad', 'cancelled', 'failed', 'impossible',
]);
const IN_PROGRESS_STATUSES = new Set(['in_progress', 'on_site', 'paborjad']);
const GEOFENCE_STATUSES = new Set(['dispatched', 'en_route']);

function todayKey(now: number): string {
  return new Date(now).toISOString().split('T')[0];
}

function scheduledOnDate(order: Order, dateStr: string): boolean {
  if (!order.scheduledDate) return true; // antas vara dagens om datum saknas
  const ds = typeof order.scheduledDate === 'string' ? order.scheduledDate.split('T')[0] : '';
  return ds === dateStr;
}

// Skiftstart: visas innan något uppdrag påbörjats idag och ger en snabb överblick
// över dagens pass (antal uppdrag + första tid). Döljs av anroparen om en
// 10-minutersvarning redan är aktiv.
export function computeShiftStartNudge(
  orders: Order[] | undefined,
  now: number = Date.now(),
): ContextNudge | null {
  if (!orders || orders.length === 0) return null;

  const anyStarted = orders.some(o => !!o.actualStartTime);
  if (anyStarted) return null;

  const dateStr = todayKey(now);
  const todays = orders.filter(
    o => !TERMINAL_STATUSES.has(o.status) && scheduledOnDate(o, dateStr),
  );
  if (todays.length === 0) return null;

  const times = todays
    .map(o => o.scheduledTimeStart || o.scheduledStartTime)
    .filter((t): t is string => !!t)
    .sort();
  const firstTime = times.length > 0 ? times[0] : null;

  const count = todays.length;
  const body = firstTime
    ? `${count} uppdrag idag. Första kl ${firstTime}.`
    : `${count} uppdrag planerade idag.`;

  return {
    type: 'shiftStart',
    key: `shift:${dateStr}`,
    title: 'Dagens pass',
    body,
  };
}

// Sista uppdraget: exakt ett aktivt fältuppdrag kvar OCH passet är igång (något
// klart eller det kvarvarande pågår) så att vi inte krockar med skiftstart.
export function computeLastTaskNudge(
  orders: Order[] | undefined,
  now: number = Date.now(),
): ContextNudge | null {
  if (!orders || orders.length === 0) return null;

  const active = orders.filter(o => !DONE_STATUSES.has(o.status) && o.status !== 'failed' && o.status !== 'impossible');
  if (active.length !== 1) return null;

  const order = active[0];
  const anyDone = orders.some(o => DONE_STATUSES.has(o.status));
  const inProgress = IN_PROGRESS_STATUSES.has(order.status);
  // Kräver att passet faktiskt är igång — annars är detta bara "ett uppdrag idag".
  if (!anyDone && !inProgress) return null;

  const name = order.customerName || order.address || 'uppdraget';
  return {
    type: 'lastTask',
    key: `last:${order.id}`,
    title: '1 uppdrag kvar',
    body: inProgress
      ? `${name} — färdigställ för att avsluta dagen?`
      : `${name} — sista uppdraget för dagen.`,
    orderId: String(order.id),
  };
}

const WET_KEYWORDS = ['regn', 'skur', 'nederbörd', 'åska', 'snö', 'storm', 'rain', 'snow', 'thunder', 'sleet', 'drizzle'];

function mentionsWet(text: string | undefined): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  return WET_KEYWORDS.some(k => lower.includes(k));
}

// Väder: torrt just nu (ingen nederbörd) men en vädervarning antyder regn/snö på
// väg — uppmana till att ta foton medan det är torrt. Konservativ: kräver en
// fuktrelaterad varning, att det inte redan regnar och att det finns ett uppdrag.
export function computeWeatherPhotoNudge(
  weather: WeatherData | undefined,
  hasActiveOrder: boolean,
  now: number = Date.now(),
): ContextNudge | null {
  if (!weather || !hasActiveOrder) return null;
  if (typeof weather.precipitation !== 'number' || weather.precipitation > 0) return null;
  if (mentionsWet(weather.description) || mentionsWet(weather.icon)) return null;

  const wetWarning = (weather.warnings || []).some(mentionsWet);
  if (!wetWarning) return null;

  return {
    type: 'weatherPhoto',
    key: `photo:${todayKey(now)}`,
    title: 'Ta foton nu',
    body: 'Det är torrt just nu men regn är på väg — passa på att ta foton medan det är torrt.',
  };
}

// Nästan framme: föraren är på väg och inom 100–600 m från nästa uppdrag, men har
// inte nått geofence-zonen (100 m) ännu. Föreslår att öppna uppdraget.
export function computeNearNextOrderNudge(
  nextOrder: Order | null | undefined,
  distanceKm: number | null | undefined,
  geofenceActive: boolean,
): ContextNudge | null {
  if (!nextOrder || geofenceActive) return null;
  if (!GEOFENCE_STATUSES.has(nextOrder.status)) return null;
  if (typeof distanceKm !== 'number' || !isFinite(distanceKm)) return null;
  if (distanceKm < 0.1 || distanceKm > 0.6) return null;

  const meters = Math.round((distanceKm * 1000) / 10) * 10;
  const name = nextOrder.customerName || nextOrder.address || 'nästa uppdrag';
  return {
    type: 'nearNextOrder',
    key: `near:${nextOrder.id}`,
    title: 'Nästan framme',
    body: `Du är ca ${meters} m från ${name}. Öppna uppdraget?`,
    orderId: String(nextOrder.id),
  };
}
