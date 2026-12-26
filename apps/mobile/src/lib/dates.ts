/** Today on this phone, as the API's days are written: "2026-12-20". */
export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

export function yesterdayIso(): string {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return todayIso(date);
}

function isoDay(date: Date): string {
  return todayIso(date);
}

/** "Today", "Yesterday", "Tomorrow", or "Mon 12 Oct" (with the year when it isn't this year). */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const tomorrow = new Date(now);
  tomorrow.setDate(now.getDate() + 1);
  if (iso === todayIso(now)) return "Today";
  if (iso === isoDay(yesterday)) return "Yesterday";
  if (iso === isoDay(tomorrow)) return "Tomorrow";
  const date = new Date(`${iso}T00:00:00`);
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** For the middle of a sentence: "today", "yesterday", "tomorrow", or "on Mon, 12 Oct". */
export function dayPhrase(iso: string, now: Date = new Date()): string {
  const label = dayLabel(iso, now);
  return ["Today", "Yesterday", "Tomorrow"].includes(label)
    ? label.toLowerCase()
    : `on ${label}`;
}

/** Whether `text` is a real day written "2026-03-14". */
export function isDay(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [year, month, day] = text.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  // 2026-02-30 rolls over to March, so it isn't a real day.
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

/** A real day that isn't after today. */
export function isPastOrToday(text: string, now: Date = new Date()): boolean {
  return isDay(text) && text <= todayIso(now);
}

/** Every day from `start` to `end`, at most `limit` of them; none when a day isn't real. */
export function daysBetween(
  start: string,
  end: string,
  limit: number,
): string[] {
  if (!isDay(start) || !isDay(end)) return [];
  const days: string[] = [];
  const date = new Date(`${start}T00:00:00`);
  while (days.length < limit && todayIso(date) <= end) {
    days.push(todayIso(date));
    date.setDate(date.getDate() + 1);
  }
  return days;
}

/** A real day that isn't before today. */
export function isTodayOrLater(text: string, now: Date = new Date()): boolean {
  return isDay(text) && text >= todayIso(now);
}
