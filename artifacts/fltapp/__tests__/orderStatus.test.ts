import { describe, expect, it } from 'vitest';
import {
  TERMINAL_STATUSES,
  getNextStatus,
  getNextStatusLabel,
  isTerminalStatus,
} from '../lib/orderStatus';
import type { OrderStatus } from '../types';

describe('getNextStatus — giltiga fältförararsteg', () => {
  const transitions: [OrderStatus, OrderStatus][] = [
    ['ny', 'dispatched'],
    ['planerad', 'dispatched'],
    ['skapad', 'dispatched'],
    ['planerad_pre', 'dispatched'],
    ['planerad_resurs', 'dispatched'],
    ['planerad_las', 'dispatched'],
    ['planned', 'dispatched'],
    ['dispatched', 'en_route'],
    ['en_route', 'in_progress'],
    ['on_site', 'in_progress'],
    ['in_progress', 'utford'],
    ['paborjad', 'utford'],
  ];

  for (const [from, to] of transitions) {
    it(`${from} → ${to}`, () => {
      expect(getNextStatus(from)).toBe(to);
    });
  }
});

describe('getNextStatus — terminala/okända statusar ger null', () => {
  for (const status of TERMINAL_STATUSES) {
    it(`terminal ${status} → null`, () => {
      expect(getNextStatus(status)).toBeNull();
    });
  }

  it('okänd status → null', () => {
    expect(getNextStatus('inte_en_riktig_status' as OrderStatus)).toBeNull();
  });
});

describe('isTerminalStatus', () => {
  for (const status of TERMINAL_STATUSES) {
    it(`är true för terminal status ${status}`, () => {
      expect(isTerminalStatus(status)).toBe(true);
    });
  }

  it('är false för pågående statusar', () => {
    expect(isTerminalStatus('dispatched')).toBe(false);
    expect(isTerminalStatus('en_route')).toBe(false);
    expect(isTerminalStatus('in_progress')).toBe(false);
  });
});

describe('getNextStatusLabel', () => {
  it('mappar kända statusar till svenska etiketter', () => {
    expect(getNextStatusLabel('dispatched')).toBe('På plats');
    expect(getNextStatusLabel('en_route')).toBe('Starta arbete');
    expect(getNextStatusLabel('in_progress')).toBe('Slutför arbete');
  });

  it('faller tillbaka till "Nästa steg" för okända statusar', () => {
    expect(getNextStatusLabel('nåt_annat' as OrderStatus)).toBe('Nästa steg');
  });
});
