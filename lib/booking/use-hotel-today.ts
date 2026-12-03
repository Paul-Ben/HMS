"use client";

import { useSyncExternalStore } from "react";
import { todayIso } from "@/lib/booking/dates";

const subscribe = () => () => {};
const getSnapshot = () => todayIso();
const getServerSnapshot = () => "";

/**
 * Today's date in the hotel time zone, but only after hydration. Returning an
 * empty string during prerender keeps static pages from freezing the build
 * date into the booking form.
 */
export function useHotelToday() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
