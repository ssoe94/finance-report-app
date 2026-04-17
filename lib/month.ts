const MONTH_KEY_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isValidMonthKey(value: string) {
  return MONTH_KEY_PATTERN.test(value);
}

export function shiftMonthKey(monthKey: string, monthOffset: number) {
  if (!isValidMonthKey(monthKey)) {
    return null;
  }

  const [yearText, monthText] = monthKey.split("-");
  const year = Number(yearText);
  const month = Number(monthText);
  const totalMonths = year * 12 + (month - 1) + monthOffset;
  const shiftedYear = Math.floor(totalMonths / 12);
  const shiftedMonth = (totalMonths % 12) + 1;

  return `${shiftedYear.toString().padStart(4, "0")}-${shiftedMonth
    .toString()
    .padStart(2, "0")}`;
}

export function getPreviousMonthKey(monthKey: string) {
  return shiftMonthKey(monthKey, -1);
}

export function getSameMonthLastYearKey(monthKey: string) {
  return shiftMonthKey(monthKey, -12);
}
