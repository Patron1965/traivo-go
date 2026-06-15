import type { OrderStatus } from '../types';

export const FIELD_DRIVER_SEQUENCE: OrderStatus[] = [
  'planerad_resurs',
  'planerad_las',
  'dispatched',
  'en_route',
  'in_progress',
  'utford',
];

export const TERMINAL_STATUSES: OrderStatus[] = [
  'utford',
  'completed',
  'avslutad',
  'fakturerad',
  'cancelled',
  'impossible',
  'failed',
];

/**
 * Returns the next status for an order's quick-advance flow.
 *
 * This utility is designed for the field-driver mobile flow (the primary
 * Traivo GO use case):
 *   planerad_resurs / planerad_las → dispatched → en_route → in_progress → utford
 *
 * Additional handled cases:
 *   - planned  → dispatched  (driver-initial state)
 *   - on_site  → in_progress (driver-flow intermediate state)
 *
 * Terminal statuses (utford, completed, avslutad, etc.) return null.
 * The server treats both 'utford' and 'completed' as the completed
 * executionStatus, so this function's 'utford' return for in_progress
 * is safe for all order types.
 *
 * Each status is handled explicitly to avoid ambiguity across overlapping
 * field-driver and driver sequences.
 */
export function getNextStatus(current: OrderStatus): OrderStatus | null {
  switch (current) {
    case 'ny':
    case 'planerad':
    case 'skapad':
    case 'planerad_pre':
    case 'planerad_resurs':
    case 'planerad_las':
    case 'planned':
      return 'dispatched';
    case 'dispatched':
      return 'en_route';
    case 'en_route':
      return 'in_progress';
    case 'on_site':
      return 'in_progress';
    case 'in_progress':
    case 'paborjad':
      return 'utford';
    default:
      return null;
  }
}

export function getNextStatusLabel(status: OrderStatus): string {
  const labels: Record<string, string> = {
    ny: 'Starta resa',
    planerad: 'Starta resa',
    skapad: 'Starta resa',
    planerad_pre: 'Starta resa',
    planerad_resurs: 'Starta resa',
    planerad_las: 'Starta resa',
    planned: 'Starta resa',
    dispatched: 'På plats',
    en_route: 'Starta arbete',
    on_site: 'Starta arbete',
    in_progress: 'Slutför arbete',
    paborjad: 'Slutför arbete',
  };
  return labels[status] || 'Nästa steg';
}

export function getNextStatusIcon(status: OrderStatus): string {
  const icons: Record<string, string> = {
    ny: 'navigation',
    planerad: 'navigation',
    skapad: 'navigation',
    planerad_pre: 'navigation',
    planerad_resurs: 'navigation',
    planerad_las: 'navigation',
    planned: 'navigation',
    dispatched: 'map-pin',
    en_route: 'play',
    on_site: 'play',
    in_progress: 'check-circle',
    paborjad: 'check-circle',
  };
  return icons[status] || 'arrow-right';
}

export function isTerminalStatus(status: OrderStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}
