import { utcDay } from "./utc-day.js";

export const utcHoursAndMinutes = (time: string): string =>
  new Date(time).toISOString().slice("yyyy-mm-ddT".length, "yyyy-mm-ddThh:mm".length);

export const utcMinute = (time: string): string => `${utcDay(time)} ${utcHoursAndMinutes(time)} UTC`;
