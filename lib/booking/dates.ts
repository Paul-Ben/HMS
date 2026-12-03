import { addDays, differenceInCalendarDays, format, isValid, parseISO } from "date-fns";

const DEFAULT_HOTEL_TIME_ZONE = "Africa/Lagos";

export function hotelTimeZone() {
  return process.env.NEXT_PUBLIC_HOTEL_TIMEZONE?.trim() || DEFAULT_HOTEL_TIME_ZONE;
}

export function todayIso(timeZone = hotelTimeZone()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function addDaysIso(isoDate: string, days: number) {
  return format(addDays(parseISO(isoDate), days), "yyyy-MM-dd");
}

export function isValidIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = parseISO(value);
  return isValid(parsed) && format(parsed, "yyyy-MM-dd") === value;
}

export function nightsBetweenIso(checkIn: string, checkOut: string) {
  return differenceInCalendarDays(parseISO(checkOut), parseISO(checkIn));
}

export function defaultStay() {
  const checkIn = addDaysIso(todayIso(), 1);
  return { checkIn, checkOut: addDaysIso(checkIn, 2) };
}

export function formatDateTimeInZone(
  value: string,
  timeZone = hotelTimeZone(),
) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";

  return new Intl.DateTimeFormat("en-NG", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(date);
}
