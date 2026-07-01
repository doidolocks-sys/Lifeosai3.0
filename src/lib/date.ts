// Date utilities — timezone-safe day keys (YYYY-MM-DD) in America/Cuiaba.

export function dayKey(date: Date = new Date()): string {
  // Format in America/Cuiaba timezone to avoid day-rollover drift
  const opts: Intl.DateTimeFormatOptions = {
    timeZone: "America/Cuiaba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  };
  const parts = new Intl.DateTimeFormat("en-CA", opts).formatToParts(date);
  const y = parts.find((p) => p.type === "year")?.value;
  const m = parts.find((p) => p.type === "month")?.value;
  const d = parts.find((p) => p.type === "day")?.value;
  return `${y}-${m}-${d}`;
}

export function todayKey(): string {
  return dayKey(new Date());
}

// Returns true if `a` (YYYY-MM-DD) is strictly before `b`.
export function isBefore(a: string, b: string): boolean {
  return a < b;
}

export function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function diffDaysFromNow(past: Date | string): number {
  const d = typeof past === "string" ? new Date(past) : past;
  const ms = Date.now() - d.getTime();
  return Math.floor(ms / (1000 * 60 * 60 * 24));
}

/**
 * Computes the age breakdown (years, months, days) from a birth date to now.
 * Uses calendar math (not just days/30.44) for accurate month/year counts.
 */
export function ageFromBirth(birth: Date | string): {
  years: number;
  months: number;
  days: number;
  totalMonths: number;
  totalDays: number;
} {
  const b = typeof birth === "string" ? new Date(birth) : birth;
  const now = new Date();

  let years = now.getFullYear() - b.getFullYear();
  let months = now.getMonth() - b.getMonth();
  let days = now.getDate() - b.getDate();

  if (days < 0) {
    months -= 1;
    // days in the previous month
    const prevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
    days += prevMonth.getDate();
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) {
    years = 0;
    months = 0;
    days = 0;
  }

  const totalDays = Math.max(
    0,
    Math.floor((now.getTime() - b.getTime()) / (1000 * 60 * 60 * 24))
  );
  const totalMonths = years * 12 + months;

  return { years, months, days, totalMonths, totalDays };
}

export type DateFormat = "DD/MM/YYYY" | "MM/DD/YYYY";

/**
 * Parse a date string flexibly, handling multiple formats.
 *
 * Supported formats:
 *   - YYYY-MM-DD or YYYY/MM/DD (ISO) — always unambiguous
 *   - DD/MM/YYYY or MM/DD/YYYY — resolved according to `preference`
 *   - Smart detection: if first segment > 12 → must be day; if second > 12 → must be month
 *   - Fallback: native Date parser
 */
export function parseDateFlexible(
  v: unknown,
  preference: DateFormat = "DD/MM/YYYY"
): Date | null {
  if (!v) return null;
  if (v instanceof Date) return v;
  const s = String(v).trim();
  if (!s) return null;

  // 1) ISO format: YYYY-MM-DD or YYYY/MM/DD
  const iso = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (iso) {
    const d = new Date(
      `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}T12:00:00Z`
    );
    return isNaN(d.getTime()) ? null : d;
  }

  // 2) Non-ISO: XX/XX/YYYY or XX-XX-YYYY
  const nonIso = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (nonIso) {
    const a = parseInt(nonIso[1], 10);
    const b = parseInt(nonIso[2], 10);
    const year = parseInt(nonIso[3], 10);

    let day: number, month: number;
    if (a > 12 && b <= 12) {
      day = a;
      month = b;
    } else if (b > 12 && a <= 12) {
      month = a;
      day = b;
    } else {
      if (preference === "DD/MM/YYYY") {
        day = a;
        month = b;
      } else {
        month = a;
        day = b;
      }
    }

    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const d = new Date(
      `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}T12:00:00Z`
    );
    return isNaN(d.getTime()) ? null : d;
  }

  // 3) Fallback: native parser
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

/**
 * Format a date (Date or YYYY-MM-DD string) according to the user's preferred format.
 * Returns a human-readable string like "15/06/2025" or "06/15/2025".
 */
export function formatDate(
  date: Date | string,
  format: DateFormat = "DD/MM/YYYY"
): string {
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "—";

  const opts: Intl.DateTimeFormatOptions = {
    timeZone: "America/Cuiaba",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  };
  const parts = new Intl.DateTimeFormat("en-CA", opts).formatToParts(d);
  const y = parts.find((p) => p.type === "year")?.value ?? "????";
  const m = parts.find((p) => p.type === "month")?.value ?? "??";
  const day = parts.find((p) => p.type === "day")?.value ?? "??";

  if (format === "DD/MM/YYYY") {
    return `${day}/${m}/${y}`;
  }
  return `${m}/${day}/${y}`;
}

/** Formats an age breakdown into a human-readable pt-BR string. */
export function formatAge(birth: Date | string): string {
  const a = ageFromBirth(birth);
  if (a.years >= 1) {
    return `${a.years} ${a.years === 1 ? "ano" : "anos"} e ${a.months} ${
      a.months === 1 ? "mês" : "meses"
    }`;
  }
  return `${a.totalMonths} ${a.totalMonths === 1 ? "mês" : "meses"} e ${a.days} ${
    a.days === 1 ? "dia" : "dias"
  }`;
}
