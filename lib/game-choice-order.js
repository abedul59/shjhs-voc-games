export const KEEP_GAME_CHOICE_ORDER = '@game-options:keep-order';

export function orderGameOptions(options, shuffle = true, random = Math.random) {
  const ordered = [...options];
  if (!shuffle) return ordered;
  for (let i = ordered.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ordered[i], ordered[j]] = [ordered[j], ordered[i]];
  }
  return ordered;
}
