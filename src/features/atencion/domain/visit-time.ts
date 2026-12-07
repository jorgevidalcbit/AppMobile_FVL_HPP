/**
 * Date and time of the visit as the clinician sees them on P-01: `dd/mm/aaaa hh:mm`, in the local
 * time of the phone (the instant plus its offset from UTC). It is read-only and automatic
 * (P01-S01), so there is no parsing here. The same instant is shown as `hh:mm` where only the time of
 * the day matters (the confirmation time of the diagnosis, P-05).
 *
 * @author Jorge Vidal Orozco
 * @version 1.1.0
 */

const MS_PER_MINUTE = 60_000;

const pad = (value: number, length = 2): string => value.toString().padStart(length, '0');

const localOf = (epochMs: number, offsetMin: number): Date => {
  const local = new Date(epochMs + offsetMin * MS_PER_MINUTE);
  if (Number.isNaN(local.getTime())) {
    throw new RangeError('The visit instant is not a valid date');
  }
  return local;
};

export const formatVisitDateTime = (epochMs: number, offsetMin: number): string => {
  const local = localOf(epochMs, offsetMin);
  const day = pad(local.getUTCDate());
  const month = pad(local.getUTCMonth() + 1);
  const year = pad(local.getUTCFullYear(), 4);
  return `${day}/${month}/${year} ${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`;
};

export const formatVisitClock = (epochMs: number, offsetMin: number): string => {
  const local = localOf(epochMs, offsetMin);
  return `${pad(local.getUTCHours())}:${pad(local.getUTCMinutes())}`;
};
