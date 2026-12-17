export const SENTENCE_BLOCK_SETTINGS_PREFIX = '@sentence-blocks:';
export const MAX_BRICK_PENALTY_SECONDS = 60;
const modes = ['classic', 'adaptive', 'bricks'];

export function readSentenceBlockSettings(units, fallbackPenalty = 5) {
  let saved;
  try {
    const marker = units?.find(value => typeof value === 'string' && value.startsWith(SENTENCE_BLOCK_SETTINGS_PREFIX));
    if (marker) saved = JSON.parse(marker.slice(SENTENCE_BLOCK_SETTINGS_PREFIX.length));
  } catch { /* Use defaults for previously malformed settings. */ }
  return Object.fromEntries(modes.map(mode => {
    const setting = saved?.[mode];
    const isBricks = mode === 'bricks';
    const validSeconds = Number.isInteger(setting?.penaltySeconds) &&
      setting.penaltySeconds >= 0 && setting.penaltySeconds <= MAX_BRICK_PENALTY_SECONDS;
    const validPenalty = Number.isInteger(setting?.penalty) && setting.penalty >= 0 && setting.penalty <= 100;
    // Older shared settings could store the previous default of 5 even without an override.
    const legacyBrickDefault = isBricks && !validSeconds && setting?.penalty === 5;
    return [mode, {
      penalty: validPenalty && !legacyBrickDefault ? setting.penalty : isBricks ? 3 : fallbackPenalty,
      ...(isBricks ? { penaltySeconds: validSeconds ? setting.penaltySeconds : 2 } : {}),
      speak: setting?.speak !== false
    }];
  }));
}

export function writeSentenceBlockSettings(units, settings) {
  const marker = SENTENCE_BLOCK_SETTINGS_PREFIX + JSON.stringify(settings);
  return [...units.filter(value => !String(value).startsWith(SENTENCE_BLOCK_SETTINGS_PREFIX)), marker];
}
