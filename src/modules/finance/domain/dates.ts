export function civil(value: string): string {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    value < "1900-01-01" ||
    value > "2200-12-31"
  )
    throw new Error("Data inválida.");
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value)
    throw new Error("Data inválida.");
  return value;
}
export function today(timeZone = "America/Sao_Paulo") {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
export function dateInMonth(year: number, month: number, day: number) {
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(day, last), 12))
    .toISOString()
    .slice(0, 10);
}
export function shiftMonth(date: string, months: number, anchorDay?: number) {
  civil(date);
  const [y, m, d] = date.split("-").map(Number);
  const target = new Date(Date.UTC(y, m - 1 + months, 1));
  return dateInMonth(
    target.getUTCFullYear(),
    target.getUTCMonth(),
    anchorDay ?? d,
  );
}
export function invoiceDates(
  purchase: string,
  closingDay: number,
  dueDay: number,
) {
  civil(purchase);
  if (
    ![closingDay, dueDay].every((d) => Number.isInteger(d) && d >= 1 && d <= 31)
  )
    throw new Error("Dia do cartão inválido.");
  const [y, m] = purchase.split("-").map(Number);
  let closing = dateInMonth(y, m - 1, closingDay);
  if (purchase >= closing) closing = shiftMonth(closing, 1, closingDay);
  const [cy, cm] = closing.split("-").map(Number);
  let due = dateInMonth(cy, cm - 1, dueDay);
  if (due <= closing) due = shiftMonth(due, 1, dueDay);
  return { closing, due };
}
