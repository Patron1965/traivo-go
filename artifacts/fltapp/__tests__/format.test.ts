import { describe, expect, it } from 'vitest';
import { formatDuration, formatPrice } from '../lib/format';

// Normalisera olika no-break-mellanslag (sv-SE använder dem som tusentalsavgränsare)
// till vanligt mellanslag så jämförelserna blir robusta över ICU-versioner.
function norm(s: string): string {
  return s.replace(/\s/g, ' ');
}

describe('formatPrice (öre → kr)', () => {
  it('konverterar öre till kronor med två decimaler', () => {
    expect(formatPrice(0)).toBe('0,00 kr');
    expect(formatPrice(99)).toBe('0,99 kr');
    expect(formatPrice(100)).toBe('1,00 kr');
    expect(formatPrice(150)).toBe('1,50 kr');
    expect(formatPrice(12345)).toBe('123,45 kr');
  });

  it('grupperar tusental enligt svensk locale', () => {
    expect(norm(formatPrice(123456789))).toBe('1 234 567,89 kr');
  });

  it('returnerar tankstreck för null/undefined/NaN', () => {
    expect(formatPrice(null)).toBe('–');
    expect(formatPrice(undefined)).toBe('–');
    expect(formatPrice(NaN)).toBe('–');
  });
});

describe('formatDuration', () => {
  it('formaterar positiva minuter', () => {
    expect(formatDuration(1)).toBe('1 min');
    expect(formatDuration(30)).toBe('30 min');
  });

  it('returnerar "Ej angiven" för saknade eller icke-positiva värden', () => {
    expect(formatDuration(0)).toBe('Ej angiven');
    expect(formatDuration(-5)).toBe('Ej angiven');
    expect(formatDuration(null)).toBe('Ej angiven');
    expect(formatDuration(undefined)).toBe('Ej angiven');
  });
});
