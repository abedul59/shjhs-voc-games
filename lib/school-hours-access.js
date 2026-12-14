export const SCHOOL_HOURS_LABEL = '週一至週五 07:30–16:45';
export const REMEDIAL_SCHOOL_HOURS_LABEL = '週一至週五 07:30–17:30';
export const schoolHoursLabel = remedial => remedial ? REMEDIAL_SCHOOL_HOURS_LABEL : SCHOOL_HOURS_LABEL;
export const isRemedialClassName = name => /學習扶助|學扶/.test(String(name || '').replace(/\s+/g, ''));

export const isTaipeiSchoolHours = (date = new Date(), remedial = false) => {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Taipei',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(date).filter(part => part.type !== 'literal').map(part => [part.type, part.value]));

  if (!['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(parts.weekday)) return false;
  const minutes = Number(parts.hour) * 60 + Number(parts.minute);
  return minutes >= 7 * 60 + 30 && minutes < (remedial ? 17 * 60 + 30 : 16 * 60 + 45);
};

export const effectiveGameWhitelist = (regularGames, schoolHoursGames, date = new Date(), remedial = false) => {
  const regular = Array.isArray(regularGames) ? regularGames : ['ALL'];
  const school = Array.isArray(schoolHoursGames) ? schoolHoursGames : ['ALL'];
  return isTaipeiSchoolHours(date, remedial) ? school : regular;
};
