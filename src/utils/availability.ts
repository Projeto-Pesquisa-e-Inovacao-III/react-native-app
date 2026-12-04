import { getPersonalHours } from '../constants/personal';

export const WEEKDAY_PT: Record<number, string> = {
  0: 'domingo',
  1: 'segunda',
  2: 'terca',
  3: 'quarta',
  4: 'quinta',
  5: 'sexta',
  6: 'sabado',
};

/**
 * Checks upcoming 14-day availability for a personal trainer, skipping disabled
 * weekdays, and returns ISO dates (`YYYY-MM-DD`) that have zero open slots.
 */
export async function fetchUpcomingUnavailableDates(
  personalId: number,
  disabledDays: readonly string[]
): Promise<string[]> {
  const disabledSet = new Set(disabledDays);
  const base = new Date();
  const datesToCheck: string[] = [];

  for (let i = 1; i <= 14; i++) {
    const d = new Date(base.getFullYear(), base.getMonth(), base.getDate() + i);
    const weekday = WEEKDAY_PT[d.getDay()];
    if (disabledSet.has(weekday)) continue;

    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const dayStr = String(d.getDate()).padStart(2, '0');
    datesToCheck.push(`${y}-${m}-${dayStr}`);
  }

  const results = await Promise.all(
    datesToCheck.map(async (isoDate) => {
      try {
        const res = await getPersonalHours(personalId, isoDate, 'PRESENCIAL');
        const hours = res.data;
        return !Array.isArray(hours) || hours.length === 0 ? isoDate : null;
      } catch {
        return null;
      }
    })
  );

  return results.filter((isoDate): isoDate is string => isoDate !== null);
}
