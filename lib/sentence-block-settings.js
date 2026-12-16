export const SENTENCE_BLOCK_SETTINGS_PREFIX = '@sentence-blocks:';
const modes = ['classic', 'adaptive', 'bricks'];

export function readSentenceBlockSettings(units, fallbackPenalty = 5) {
  let saved;
  try {
    const marker = units?.find(value => typeof value === 'string' && value.startsWith(SENTENCE_BLOCK_SETTINGS_PREFIX));
    if (marker) saved = JSON.parse(marker.slice(SENTENCE_BLOCK_SETTINGS_PREFIX.length));
  } catch { /* Use defaults for previously malformed settings. */ }
  return Object.fromEntries(modes.map(mode => {
    const setting = saved?.[mode];
    return [mode, {
      penalty: Number.isInteger(setting?.penalty) && setting.penalty >= 0 && setting.penalty <= 100 ? setting.penalty : fallbackPenalty,
      speak: setting?.speak !== false
    }];
  }));
}

export function writeSentenceBlockSettings(units, settings) {
  const marker = SENTENCE_BLOCK_SETTINGS_PREFIX + JSON.stringify(settings);
  return [...units.filter(value => !String(value).startsWith(SENTENCE_BLOCK_SETTINGS_PREFIX)), marker];
}
