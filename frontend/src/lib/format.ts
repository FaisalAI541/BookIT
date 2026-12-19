const priceFormatter = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 2,
});

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export function formatPrice(amount: number): string {
  return priceFormatter.format(amount);
}

export function formatEventDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return dateFormatter.format(date);
}

export function isPastDate(value: string): boolean {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return false;
  }
  return date.getTime() < Date.now();
}

export function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export const seatsPerRow = 8;

export function rowLabel(index: number): string {
  let row = index + 1;
  let label = "";
  while (row > 0) {
    row--;
    label = String.fromCharCode(65 + row % 26) + label;
    row = Math.floor(row / 26);
  }
  return label;
}

export function seatLabel(number: number): string {
  return rowLabel(Math.floor((number - 1) / seatsPerRow)) + ((number - 1) % seatsPerRow + 1);
}
