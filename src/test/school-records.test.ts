import { describe, expect, it } from 'vitest';
import { passRate, phoneNumber, positiveMoney, schoolDate } from '@/lib/school';
import { getVehicleAlerts } from '@/lib/vehicleAlerts';
import { readPages } from '@/lib/readPages';

describe('School records', () => {
  it('uses the school date when Tunis moves past midnight', () => {
    expect(schoolDate(new Date('2026-11-24T23:30:00Z'))).toBe('2026-11-25');
  });

  it('calculates pass rate from decided attempts', () => {
    expect(passRate([{ result: 'pass' }, { result: 'pending' }, { result: 'absent' }])).toBe(100);
    expect(passRate([{ result: 'pending' }, { result: 'absent' }])).toBeNull();
  });

  it('normalizes phone numbers and rejects nonnumeric contact data', () => {
    expect(phoneNumber.parse(' +216 20 000 001 ')).toBe('+21620000001');
    expect(phoneNumber.safeParse('invalid phone').success).toBe(false);
  });

  it('requires positive amounts and accepts three decimal places', () => {
    expect(positiveMoney.safeParse('12.345').success).toBe(true);
    for (const amount of ['0', '-1', '12.3456']) {
      expect(positiveMoney.safeParse(amount).success).toBe(false);
    }
  });

  it('includes records beyond the first API page and propagates read failures', async () => {
    const records = Array.from({ length: 1300 }, (_, id) => ({ id }));
    expect(await readPages(async (from, to) => ({ data: records.slice(from, to + 1), error: null }))).toEqual(records);
    const error = new Error('Unavailable');
    await expect(readPages(async () => ({ data: null, error }))).rejects.toBe(error);
  });
});

describe('Fleet alerts', () => {
  const vehicle = {
    status: 'available',
    insurance_expiry: '2026-11-25',
    technical_inspection_expiry: null,
    next_maintenance: null,
    mileage: 9500,
    oil_change_mileage: 0,
    oil_change_date: null,
  };

  it('distinguishes the expiry day and supports a zero-mileage service baseline', () => {
    expect(getVehicleAlerts(vehicle, '2026-11-25')).toMatchObject([
      { type: 'insurance', severity: 'warning', remaining: 0 },
      { type: 'oil', severity: 'warning', remaining: 500 },
    ]);
  });

  it('reminds staff after six calendar months regardless of mileage', () => {
    const alerts = getVehicleAlerts({ ...vehicle, mileage: 100, oil_change_date: '2026-05-25' }, '2026-11-25');
    expect(alerts.find(alert => alert.type === 'oil')).toMatchObject({ severity: 'danger', remaining: 0 });
  });
});
