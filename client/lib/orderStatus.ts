import type { OrderStatus } from '../types';

export const FIELD_DRIVER_SEQUENCE: OrderStatus[] = [
  'planerad_resurs',
  'planerad_las',
  'dispatched',
  'en_route',
  'in_progress',
  'utford',
];

export const DRIVER_STATUS_SEQUENCE: OrderStatus[] = [
  'planned',
  'dispatched',
  'en_route',
  'on_site',
  'in_progress',
  'completed',
];

export const TERMINAL_STATUSES: OrderStatus[] = [
  'utford',
  'completed',
  'avslutad',
  'fakturerad',
  'cancelled',
  'impossible',
];

/**
 * Returns the next status for an order, handling both field-driver and
 * driver flows without ambiguity. Each status is mapped explicitly so
 * overlapping statuses (dispatched, en_route, in_progress) never get
 * routed through the wrong sequence.
 *
 * Field driver primary flow: planerad_resurs/planerad_las → dispatched →
 *   en_route → in_progress → utford
 * Driver flow:  planned → dispatched → en_route → on_site → in_progress
 *   → completed
 *
 * For shared statuses (dispatched, en_route, in_progress), the field
 * driver path is used since it is the primary mobile app flow.
 * on_site is unique to the driver flow and maps unambiguously to in_progress.
 */
export function getNextStatus(current: OrderStatus): OrderStatus | null {
  switch (current) {
    // Field driver unique initial statuses
    case 'planerad_resurs':
    case 'planerad_las':
      return 'dispatched';

    // Driver-flow unique initial status
    case 'planned':
      return 'dispatched';

    // Shared: same next status in both flows
    case 'dispatched':
      return 'en_route';

    // Shared: field driver flow goes directly to in_progress (no on_site step)
    case 'en_route':
      return 'in_progress';

    // Driver-flow unique: on_site → in_progress
    case 'on_site':
      return 'in_progress';

    // Shared: field driver terminal is utford; driver terminal is completed.
    // utford is correct for field driver orders (primary mobile flow).
    case 'in_progress':
    case 'paborjad':
      return 'utford';

    // All terminal statuses and unknown statuses return null
    default:
      return null;
  }
}

export function getNextStatusLabel(status: OrderStatus): string {
  const labels: Record<string, string> = {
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
