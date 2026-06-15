import type { Order, OrderStatus } from '../types';
import { getNextStatus, getNextStatusLabel, getNextStatusIcon } from './orderStatus';

/**
 * "Nästa steg"-motor — derives the single most relevant next action for the
 * technician from the day's orders, plus shared day-sequencing helpers so the
 * Home hero, Home preview list and the Orders list all agree on what is "on
 * deck" and how far through the day the technician is.
 *
 * Status transitions/labels/icons are delegated to `lib/orderStatus.ts` so the
 * primary button stays consistent with the existing quick-advance behaviour;
 * this module only adds contextual headlines and day-level orchestration.
 */

const FINISHED_STATUSES: OrderStatus[] = [
  'completed', 'utford', 'avslutad', 'fakturerad', 'impossible', 'failed',
];

/** An order that has reached a completed-like state. */
export function isFinished(order: Order): boolean {
  return FINISHED_STATUSES.includes(order.status);
}

/** Orders that count towards the day (everything except cancelled). */
function dayOrdersOf(orders: Order[]): Order[] {
  return orders.filter(o => o.status !== 'cancelled');
}

/**
 * The id of the order that is "on deck" (på tur) in the given display order:
 * the first actionable, unlocked order; falling back to the first actionable
 * one if every remaining order is locked. Returns null when nothing is left.
 */
export function getCurrentOrderId(orders: Order[]): string | number | null {
  const actionable = dayOrdersOf(orders).filter(o => !isFinished(o));
  const candidate = actionable.find(o => !o.isLocked) || actionable[0];
  return candidate ? candidate.id : null;
}

export interface DayProgress {
  completed: number;
  total: number;
  remaining: number;
  ratio: number;
  /** e.g. "3 av 8 klara" */
  text: string;
}

export function getDayProgress(orders: Order[] | undefined | null): DayProgress {
  const list = dayOrdersOf(orders || []);
  const total = list.length;
  const completed = list.filter(isFinished).length;
  const remaining = Math.max(0, total - completed);
  const ratio = total > 0 ? completed / total : 0;
  return { completed, total, remaining, ratio, text: `${completed} av ${total} klara` };
}

function getNavCoords(order: Order): { lat: number; lng: number } | null {
  const lat = order.taskLatitude ?? order.latitude;
  const lng = order.taskLongitude ?? order.longitude;
  if (lat != null && lng != null && lat !== 0 && lng !== 0) {
    return { lat, lng };
  }
  return null;
}

type StepPhase = 'travel' | 'arrive' | 'work' | 'finish' | 'other';

function getStepPhase(status: OrderStatus): StepPhase {
  switch (status) {
    case 'skapad':
    case 'ny':
    case 'planerad':
    case 'planerad_pre':
    case 'planerad_resurs':
    case 'planerad_las':
    case 'planned':
      return 'travel';
    case 'dispatched':
      return 'arrive';
    case 'en_route':
      return 'arrive';
    case 'on_site':
      return 'work';
    case 'in_progress':
    case 'paborjad':
      return 'finish';
    default:
      return 'other';
  }
}

/** Contextual headline kept in sync with the primary button's intent. */
function getStepTitle(status: OrderStatus, isFirst: boolean): string {
  switch (status) {
    case 'skapad':
    case 'ny':
    case 'planerad':
    case 'planerad_pre':
    case 'planerad_resurs':
    case 'planerad_las':
    case 'planned':
      return isFirst ? 'Kör till första stoppet' : 'Kör till nästa stopp';
    case 'dispatched':
      return 'Markera dig på plats';
    case 'en_route':
      return 'Starta arbetet';
    case 'on_site':
      return 'Starta arbetet';
    case 'in_progress':
    case 'paborjad':
      return 'Slutför & signera';
    default:
      return 'Nästa steg';
  }
}

export type NextStepState = 'idle' | 'done' | 'action';
export type NextStepPrimaryAction = 'advance' | 'open' | 'none';

export interface NextStep {
  state: NextStepState;
  order?: Order;
  title: string;
  subtitle: string;
  primaryAction: NextStepPrimaryAction;
  primaryLabel: string;
  primaryIcon: string;
  advanceStatus: OrderStatus | null;
  navCoords: { lat: number; lng: number } | null;
  locked: boolean;
  progress: DayProgress;
}

/**
 * Compute the single most relevant next step for the technician from the raw
 * order list. The chosen order matches Home's existing "next order" selection
 * (first unlocked active order, else first active order).
 */
export function computeNextStep(orders: Order[] | undefined | null): NextStep {
  const progress = getDayProgress(orders);
  const list = dayOrdersOf(orders || []);

  if (list.length === 0) {
    return {
      state: 'idle',
      title: 'Inga uppdrag idag',
      subtitle: 'Du har inga inbokade uppdrag just nu.',
      primaryAction: 'none',
      primaryLabel: '',
      primaryIcon: 'coffee',
      advanceStatus: null,
      navCoords: null,
      locked: false,
      progress,
    };
  }

  const active = list.filter(o => !isFinished(o));
  if (active.length === 0) {
    return {
      state: 'done',
      title: 'Alla uppdrag klara!',
      subtitle: `Bra jobbat — ${progress.text.toLowerCase()}.`,
      primaryAction: 'none',
      primaryLabel: '',
      primaryIcon: 'check-circle',
      advanceStatus: null,
      navCoords: null,
      locked: false,
      progress,
    };
  }

  const order = active.find(o => !o.isLocked) || active[0];
  const advanceStatus = getNextStatus(order.status);
  const phase = getStepPhase(order.status);
  const isFirst = progress.completed === 0;
  const navCoords = (phase === 'travel' || phase === 'arrive') ? getNavCoords(order) : null;

  let primaryAction: NextStepPrimaryAction;
  let primaryLabel: string;
  let primaryIcon: string;

  if (order.isLocked) {
    primaryAction = 'open';
    primaryLabel = 'Öppna uppdrag';
    primaryIcon = 'lock';
  } else if (advanceStatus === 'utford') {
    // Finish step goes through the detail screen so signing + auto-advance to
    // the next job happens via the existing completion flow.
    primaryAction = 'open';
    primaryLabel = 'Slutför & signera';
    primaryIcon = 'check-circle';
  } else if (advanceStatus) {
    primaryAction = 'advance';
    primaryLabel = getNextStatusLabel(order.status);
    primaryIcon = getNextStatusIcon(order.status);
  } else {
    primaryAction = 'open';
    primaryLabel = 'Öppna uppdrag';
    primaryIcon = 'arrow-right';
  }

  return {
    state: 'action',
    order,
    title: getStepTitle(order.status, isFirst),
    subtitle: order.customerName || order.orderNumber || 'Uppdrag',
    primaryAction,
    primaryLabel,
    primaryIcon,
    advanceStatus: order.isLocked ? null : advanceStatus,
    navCoords,
    locked: !!order.isLocked,
    progress,
  };
}
