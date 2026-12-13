import { orderGameOptions } from '~/lib/game-choice-order';

export function useGameOptionOrder() {
  const enabled = useState('shuffle-game-options', () => true);
  return options => orderGameOptions(options, enabled.value);
}
