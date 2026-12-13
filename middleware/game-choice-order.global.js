import { KEEP_GAME_CHOICE_ORDER } from '~/lib/game-choice-order';

export default defineNuxtRouteMiddleware(async (to) => {
  if (!import.meta.client || !(to.path.startsWith('/game-') || /^\/admin\/law-exam\/[^/]+\/games$/.test(to.path))) return;
  const enabled = useState('shuffle-game-options', () => true);
  const { data } = await useSupabaseClient().from('system_settings')
    .select('locked_units').eq('id', 1).maybeSingle();
  if (data) enabled.value = !data.locked_units?.includes(KEEP_GAME_CHOICE_ORDER);
});
