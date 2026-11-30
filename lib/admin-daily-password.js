// Use the school's calendar day even when the device is outside Taiwan.
export function adminDailyPassword(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date).map(part => [part.type, part.value]));
  return `${parts.year.slice(-2)}${parts.month}${parts.day}59`;
}
