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

const ON_SITE_MAP: Record<string, OrderStatus> = { on_site: 'en_route' };

function normalizeStatus(status: OrderStatus): OrderStatus {
  return ON_SITE_MAP[status] || status;
}

function isFieldDriverFlow(status: OrderStatus): boolean {
  return FIELD_DRIVER_SEQUENCE.includes(normalizeStatus(status));
}

function isDriverFlow(status: OrderStatus): boolean {
  return DRIVER_STATUS_SEQUENCE.includes(status);
}

export function getNextStatus(current: OrderStatus): OrderStatus | null {
  const normalized = normalizeStatus(current);
  if (isFieldDriverFlow(normalized)) {
    const idx = FIELD_DRIVER_SEQUENCE.indexOf(normalized);
    if (idx === -1 || idx >= FIELD_DRIVER_SEQUENCE.length - 1) return null;
    return FIELD_DRIVER_SEQUENCE[idx + 1];
  }
  if (isDriverFlow(current)) {
    const idx = DRIVER_STATUS_SEQUENCE.indexOf(current);
    if (idx === -1 || idx >= DRIVER_STATUS_SEQUENCE.length - 1) return null;
    return DRIVER_STATUS_SEQUENCE[idx + 1];
  }
  return null;
}

export function getNextStatusLabel(status: OrderStatus): string {
  const labels: Record<string, string> = {
    planerad_resurs: 'Starta resa',
    planerad_las: 'Starta resa',
    dispatched: 'På plats',
    en_route: 'Starta arbete',
    on_site: 'Starta arbete',
    in_progress: 'Slutför arbete',
    planned: 'Starta resa',
  };
  return labels[status] || 'Nästa steg';
}

export function getNextStatusIcon(status: OrderStatus): string {
  const icons: Record<string, string> = {
    planerad_resurs: 'navigation',
    planerad_las: 'navigation',
    dispatched: 'map-pin',
    en_route: 'play',
    on_site: 'play',
    in_progress: 'check-circle',
    planned: 'navigation',
  };
  return icons[status] || 'arrow-right';
}

export function isTerminalStatus(status: OrderStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}
