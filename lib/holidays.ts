// Austrian (Vienna) holidays and the bank business days that decide when money
// moves, computed for any year.
//
// Bank business days (ZaDiG 2018 § 4 Z 34 "Geschäftstag"): Monday to Friday, minus
// - the 13 statutory holidays (Arbeitsruhegesetz § 7 Abs 2),
// - 24 December (Bankfeiertag, Banken- and Sparkassen-Kollektivvertrag; OeNB),
// - Good Friday: not a public holiday, but Erste, Raiffeisen and BAWAG exclude it
//   from their business days and TARGET (euro settlement) is closed. Bank Austria
//   still debits on Good Friday.
// Every TARGET closing day (1 Jan, Good Friday, Easter Monday, 1 May, 25/26 Dec) is
// in this list, so the one calendar also covers SEPA direct-debit settlement.
// 31 December is a business day (earlier cut-offs). 15 November (St. Leopold)
// closes Vienna's schools only; banks are open.
import { addDays, weekdayIndex } from "./dates";

export type HolidayKind =
  /** Statutory public holiday: banks closed. */
  | "public"
  /** Banks closed, not a public holiday (24 December). */
  | "bank"
  /** Not a public holiday, but payments do not run (Good Friday). */
  | "payments"
  /** Shown for information; nothing closes for payments (St. Leopold in Vienna). */
  | "info";

export interface Holiday {
  day: string;
  name: string;
  nameDe: string;
  kind: HolidayKind;
}

/** Easter Sunday (Gregorian calendar), Meeus/Jones/Butcher algorithm. */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const cache = new Map<number, Map<string, Holiday>>();

function byDay(year: number): Map<string, Holiday> {
  const cached = cache.get(year);
  if (cached) return cached;
  const easter = easterSunday(year);
  const on = (md: string) => `${year}-${md}`;
  const list: Holiday[] = [
    { day: on("01-01"), name: "New Year's Day", nameDe: "Neujahr", kind: "public" },
    { day: on("01-06"), name: "Epiphany", nameDe: "Heilige Drei Könige", kind: "public" },
    { day: addDays(easter, -2), name: "Good Friday (no payments)", nameDe: "Karfreitag", kind: "payments" },
    { day: addDays(easter, 1), name: "Easter Monday", nameDe: "Ostermontag", kind: "public" },
    { day: on("05-01"), name: "Labour Day", nameDe: "Staatsfeiertag", kind: "public" },
    { day: addDays(easter, 39), name: "Ascension Day", nameDe: "Christi Himmelfahrt", kind: "public" },
    { day: addDays(easter, 50), name: "Whit Monday", nameDe: "Pfingstmontag", kind: "public" },
    { day: addDays(easter, 60), name: "Corpus Christi", nameDe: "Fronleichnam", kind: "public" },
    { day: on("08-15"), name: "Assumption Day", nameDe: "Mariä Himmelfahrt", kind: "public" },
    { day: on("10-26"), name: "National Day", nameDe: "Nationalfeiertag", kind: "public" },
    { day: on("11-01"), name: "All Saints' Day", nameDe: "Allerheiligen", kind: "public" },
    { day: on("11-15"), name: "St. Leopold's Day (Vienna schools)", nameDe: "Leopolditag", kind: "info" },
    { day: on("12-08"), name: "Immaculate Conception", nameDe: "Mariä Empfängnis", kind: "public" },
    { day: on("12-24"), name: "Christmas Eve (banks closed)", nameDe: "Heiliger Abend", kind: "bank" },
    { day: on("12-25"), name: "Christmas Day", nameDe: "Christtag", kind: "public" },
    { day: on("12-26"), name: "St. Stephen's Day", nameDe: "Stefanitag", kind: "public" },
  ];
  const map = new Map(list.map((h) => [h.day, h]));
  cache.set(year, map);
  return map;
}

export function holidaysIn(year: number): Holiday[] {
  return [...byDay(year).values()].sort((a, b) => (a.day < b.day ? -1 : 1));
}

export function holidayOn(day: string): Holiday | undefined {
  return byDay(+day.slice(0, 4)).get(day);
}

/** A day Austrian banks execute payments. */
export function isBankDay(day: string): boolean {
  const kind = holidayOn(day)?.kind;
  return weekdayIndex(day) < 5 && (kind === undefined || kind === "info");
}

/** Why banks do not execute payments on `day`: a holiday's name, "weekend", or null on a business day. */
export function closedReason(day: string): string | null {
  if (isBankDay(day)) return null;
  const holiday = holidayOn(day);
  return holiday && holiday.kind !== "info" ? holiday.name : "weekend";
}

/** `day` itself when banks work, otherwise the next bank business day. */
export function nextBankDay(day: string): string {
  let d = day;
  while (!isBankDay(d)) d = addDays(d, 1);
  return d;
}
