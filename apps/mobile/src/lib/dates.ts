/** Today on this phone, as the API's days are written: "2026-12-20". */
export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function isoDay(date: Date): string {
  return todayIso(date);
}

/** "Today", "Yesterday", or "Mon 12 Oct" (with the year when it isn't this year). */
export function dayLabel(iso: string, now: Date = new Date()): string {
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (iso === todayIso(now)) return "Today";
  if (iso === isoDay(yesterday)) return "Yesterday";
  const date = new Date(`${iso}T00:00:00`);
  return date.toLocaleDateString("en-IN", {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** For the middle of a sentence: "today", "yesterday", or "on Mon, 12 Oct". */
export function dayPhrase(iso: string, now: Date = new Date()): string {
  const label = dayLabel(iso, now);
  return label === "Today" || label === "Yesterday"
    ? label.toLowerCase()
    : `on ${label}`;
}
