export const PERSIAN_MONTHS = [
  "فروردین",
  "اردیبهشت",
  "خرداد",
  "تیر",
  "مرداد",
  "شهریور",
  "مهر",
  "آبان",
  "آذر",
  "دی",
  "بهمن",
  "اسفند",
];

export const WEEKDAY_HEADERS = ["ش", "ی", "د", "س", "چ", "پ", "ج"];
export function pad2(n) {
  const x = Number(n) || 0;
  return x < 10 ? `0${x}` : String(x);
}

const PERSIAN_DATE_FORMATTER = new Intl.DateTimeFormat("en-US-u-ca-persian-nu-latn", {
  year: "numeric",
  month: "numeric",
  day: "numeric",
  timeZone: "Asia/Tehran",
});
const JALALI_TO_GREGORIAN_CACHE = new Map();

export function getJalaliPartsFromDate(d) {
  try {
    const values = Object.fromEntries(
      PERSIAN_DATE_FORMATTER.formatToParts(d)
        .filter((part) => ["year", "month", "day"].includes(part.type))
        .map((part) => [part.type, part.value])
    );
    return {
      jy: Number(values.year) || 1400,
      jm: Number(values.month) || 1,
      jd: Number(values.day) || 1,
    };
  } catch {
    return { jy: 1400, jm: 1, jd: 1 };
  }
}

export function parseJalaliYmd(value) {
  const match = String(value || "").trim().match(/^(\d{4})[-/](\d{2})[-/](\d{2})$/);
  if (!match) return null;
  return { jy: Number(match[1]), jm: Number(match[2]), jd: Number(match[3]) };
}

export function jalaliYmd({ jy, jm, jd }) {
  return `${jy}-${pad2(jm)}-${pad2(jd)}`;
}

// Finds the Gregorian day by its Persian-calendar parts.  Using Intl here avoids
// jalaliday's daysInMonth/startOf edge case that affected dates such as 1402/11.
export function dateFromJalaliParts(jy, jm, jd) {
  const target = `${Number(jy)}/${Number(jm)}/${Number(jd)}`;
  const cached = JALALI_TO_GREGORIAN_CACHE.get(target);
  if (cached) return new Date(cached);
  const candidate = new Date(Date.UTC(Number(jy) + 621, 2, 15, 12));
  for (let offset = 0; offset <= 380; offset += 1) {
    const date = new Date(candidate);
    date.setUTCDate(candidate.getUTCDate() + offset);
    const parts = getJalaliPartsFromDate(date);
    if (`${parts.jy}/${parts.jm}/${parts.jd}` === target) {
      JALALI_TO_GREGORIAN_CACHE.set(target, date.getTime());
      return date;
    }
  }
  return null;
}

export function jalaliMonthDays(jy, jm) {
  const next = jm === 12 ? { jy: jy + 1, jm: 1 } : { jy, jm: jm + 1 };
  const start = dateFromJalaliParts(jy, jm, 1);
  const afterMonth = dateFromJalaliParts(next.jy, next.jm, 1);
  return start && afterMonth ? Math.round((afterMonth - start) / 86400000) : 30;
}

export function shiftJalaliMonth({ jy, jm }, delta) {
  const absoluteMonth = jy * 12 + (jm - 1) + delta;
  return { jy: Math.floor(absoluteMonth / 12), jm: (absoluteMonth % 12) + 1 };
}

