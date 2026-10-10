const IST_OFFSET_MINUTES = 330; // +05:30 (No DST)

/**
 * Returns start and end UTC Dates for a given YYYY-MM-DD calendar date in Asia/Kolkata.
 */
export function getIstDayRangeUtc(dateString: string): { startUtc: Date; endUtc: Date } {
  const [yearStr, monthStr, dayStr] = dateString.split("-");
  const year = parseInt(yearStr ?? "", 10);
  const month = parseInt(monthStr ?? "", 10);
  const day = parseInt(dayStr ?? "", 10);

  if (isNaN(year) || isNaN(month) || isNaN(day)) {
    throw new Error(`Invalid date format. Expected YYYY-MM-DD, got: ${dateString}`);
  }

  // Midnight IST = 18:30 UTC of previous calendar day
  const startUtc = new Date(
    Date.UTC(year, month - 1, day, 0, 0, 0, 0) - IST_OFFSET_MINUTES * 60 * 1000
  );
  const endUtc = new Date(
    Date.UTC(year, month - 1, day, 23, 59, 59, 999) - IST_OFFSET_MINUTES * 60 * 1000
  );

  return { startUtc, endUtc };
}

/**
 * Converts a UTC Date to an IST formatted string YYYY-MM-DD.
 */
export function formatUtcToIstDate(date: Date): string {
  const istTime = new Date(date.getTime() + IST_OFFSET_MINUTES * 60 * 1000);
  const y = istTime.getUTCFullYear();
  const m = String(istTime.getUTCMonth() + 1).padStart(2, "0");
  const d = String(istTime.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * Converts a UTC Date to an IST 24-hr time string HH:mm.
 */
export function formatUtcToIstTime(date: Date): string {
  const istTime = new Date(date.getTime() + IST_OFFSET_MINUTES * 60 * 1000);
  const hours = String(istTime.getUTCHours()).padStart(2, "0");
  const minutes = String(istTime.getUTCMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
}
