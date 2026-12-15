const FORMAT: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' };

/**
 * "2026-12-04" → "4 Dec 2026"; a timestamp → its day in the phone's time zone.
 * A bare date is built from its parts: `new Date('2026-12-04')` means midnight UTC, which is
 * still 3 Dec in some time zones (and wear dates are calendar days, see CLAUDE.md).
 */
export function formatDay(value: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year = 0, month = 1, day = 1] = value.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('en-IN', FORMAT);
  }
  return new Date(value).toLocaleDateString('en-IN', FORMAT);
}
