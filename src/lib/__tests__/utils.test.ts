import { describe, expect, it } from 'vitest';
import {
  buildZeroxWhatsAppUrl,
  calculateDeliveryFee,
  calculateZeroxEstimate,
  escapeCsvCell,
  formatINR,
  formatOrderCode,
  isSameLocalDay,
  isValidIndianPhone,
  normalizeIndianPhone,
} from '../utils';

describe('phone validation and normalization', () => {
  it('normalizes +91 and leading 0 mobile numbers', () => {
    expect(normalizeIndianPhone('+91 98765-43210')).toBe('9876543210');
    expect(normalizeIndianPhone('09876543210')).toBe('9876543210');
    expect(normalizeIndianPhone('9876543210')).toBe('9876543210');
  });

  it('validates Indian 10-digit mobile numbers starting with 6 to 9', () => {
    expect(isValidIndianPhone('9876543210')).toBe(true);
    expect(isValidIndianPhone('+91 6123456789')).toBe(true);
    expect(isValidIndianPhone('5123456789')).toBe(false);
    expect(isValidIndianPhone('98765')).toBe(false);
    expect(isValidIndianPhone('abcdefghij')).toBe(false);
  });
});

describe('Zerox estimator and WhatsApp link', () => {
  it('calculates black and white and colour print costs', () => {
    expect(calculateZeroxEstimate(2, 10, 'bw', 2, 10)).toEqual({
      copies: 2,
      pages: 10,
      rate: 2,
      total: 40,
    });
    expect(calculateZeroxEstimate(3, 5, 'color', 2, 10)).toEqual({
      copies: 3,
      pages: 5,
      rate: 10,
      total: 150,
    });
  });

  it('clamps invalid values to safe minimums', () => {
    expect(calculateZeroxEstimate(0, -4, 'bw', 2, 10).total).toBe(2);
  });

  it('detects unconfigured placeholder WhatsApp number', () => {
    const res = buildZeroxWhatsAppUrl('91XXXXXXXXXX', 1, 2, 'bw', 4);
    expect(res.configured).toBe(false);
  });

  it('builds a valid wa.me link with encoded prefilled message', () => {
    const res = buildZeroxWhatsAppUrl('919876543210', 2, 3, 'color', 60);
    expect(res.configured).toBe(true);
    expect(res.url).toContain('https://wa.me/919876543210?text=');
    expect(decodeURIComponent(res.url.split('?text=')[1])).toContain('2 copies');
    expect(decodeURIComponent(res.url.split('?text=')[1])).toContain('3 pages each');
    expect(decodeURIComponent(res.url.split('?text=')[1])).toContain('colour');
    expect(decodeURIComponent(res.url.split('?text=')[1])).toContain('₹60');
  });
});

describe('formatting and CSV escaping', () => {
  it('formats INR and order codes cleanly', () => {
    expect(formatINR(20)).toBe('₹20');
    expect(formatINR(20.5)).toBe('₹20.50');
    expect(formatOrderCode(1001)).toBe('CC-1001');
  });

  it('escapes commas, quotes and formula prefixes in CSV cells', () => {
    expect(escapeCsvCell('Hello, "world"')).toBe('"Hello, ""world"""');
    expect(escapeCsvCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCsvCell('Plain text')).toBe('Plain text');
  });

  it('checks same local day accurately', () => {
    const now = new Date('2026-12-29T10:30:00');
    expect(isSameLocalDay('2026-12-29T00:15:00', now)).toBe(true);
    expect(isSameLocalDay('2026-12-28T23:59:59', now)).toBe(false);
  });
});

describe('tiered delivery fee calculation', () => {
  it('charges ₹0 for empty cart', () => {
    expect(calculateDeliveryFee(0)).toBe(0);
    expect(calculateDeliveryFee(-2)).toBe(0);
  });

  it('charges ₹15 flat for 1 or 2 items', () => {
    expect(calculateDeliveryFee(1)).toBe(15);
    expect(calculateDeliveryFee(2)).toBe(15);
  });

  it('charges ₹10 per item for exactly 3 items', () => {
    expect(calculateDeliveryFee(3)).toBe(30);
  });

  it('charges ₹6 per item for 4 or more items', () => {
    expect(calculateDeliveryFee(4)).toBe(24);
    expect(calculateDeliveryFee(5)).toBe(30);
    expect(calculateDeliveryFee(10)).toBe(60);
  });
});
