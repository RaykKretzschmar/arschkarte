import { describe, expect, it } from 'vitest';
import { formatGermanNumber, parseGermanNumber } from './numberParser.js';

describe('parseGermanNumber', () => {
  it('parses basic integers, negatives, and unicode minus', () => {
    expect(parseGermanNumber('0')).toBe(0);
    expect(parseGermanNumber('42')).toBe(42);
    expect(parseGermanNumber('+42')).toBe(42);
    expect(parseGermanNumber('-17')).toBe(-17);
    expect(parseGermanNumber('−17')).toBe(-17);
    expect(parseGermanNumber('  1234  ')).toBe(1234);
  });

  it('parses German decimals and thousands separators', () => {
    expect(parseGermanNumber('3,14')).toBe(3.14);
    expect(parseGermanNumber('0,5')).toBe(0.5);
    expect(parseGermanNumber('1.500')).toBe(1500);
    expect(parseGermanNumber('12.000')).toBe(12000);
    expect(parseGermanNumber('1.250.000')).toBe(1250000);
    expect(parseGermanNumber('1.234,56')).toBe(1234.56);
    expect(parseGermanNumber('10 000')).toBe(10000);
  });

  it('parses US/mixed notation and decimal dots safely', () => {
    expect(parseGermanNumber('3.14')).toBe(3.14);
    expect(parseGermanNumber('0.500')).toBe(0.5);
    expect(parseGermanNumber('1,234.56')).toBe(1234.56);
  });

  it('parses percentages and German scale suffixes', () => {
    expect(parseGermanNumber('42,5%')).toBe(42.5);
    expect(parseGermanNumber('50 Tsd')).toBe(50_000);
    expect(parseGermanNumber('1,5 Mio')).toBe(1_500_000);
    expect(parseGermanNumber('2 Millionen')).toBe(2_000_000);
    expect(parseGermanNumber('3,2 Mrd.')).toBe(3_200_000_000);
    expect(parseGermanNumber('4k')).toBe(4_000);
  });

  it('rejects non-numeric strings and ambiguous units', () => {
    expect(parseGermanNumber('')).toBeNull();
    expect(parseGermanNumber('   ')).toBeNull();
    expect(parseGermanNumber('Paris')).toBeNull();
    expect(parseGermanNumber('10 km')).toBeNull();
    expect(parseGermanNumber('12:30')).toBeNull();
    expect(parseGermanNumber('3/4')).toBeNull();
    expect(parseGermanNumber('-')).toBeNull();
    expect(parseGermanNumber(null)).toBeNull();
  });

  it('formats numbers using German locale', () => {
    expect(formatGermanNumber(1500)).toBe('1.500');
    expect(formatGermanNumber(3.5)).toBe('3,5');
    expect(formatGermanNumber(-0)).toBe('0');
  });
});
