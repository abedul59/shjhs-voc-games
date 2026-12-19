export const SPELL_FEATURE = 'class-spell';
export const SPELL_ROOM_CODE = /^[A-F0-9]{8}$/;
export const SPELL_OFFLINE_MS = 45000;

const clean = value => String(value ?? '').trim();
const normalize = value => clean(value).toLowerCase().replace(/\s+/g, ' ');

export function makeSpellQuestions(rows, count, missing, shuffle) {
  const unique = new Map();
  for (const row of rows) {
    const en = clean(row.en_us);
    const zh = clean(row.zh_tw);
    if (en && zh && en.length <= 55 && zh.length <= 80 && !unique.has(normalize(en))) {
      unique.set(normalize(en), { en, zh });
    }
  }
  const words = shuffle([...unique.values()]);
  const eligible = words.filter(word => /^[a-z]{4,12}$/i.test(word.en)).slice(0, missing);
  const queue = [...eligible, ...words.filter(word => !eligible.includes(word))];
  return queue.flatMap(word => {
    if (eligible.includes(word)) {
      const index = Math.floor(word.en.length / 2);
      return [{ format: 'letter', prompt: word.zh, clue: word.en.slice(0, index) + '＿' + word.en.slice(index + 1),
        word: word.en, answer: word.en[index].toLowerCase() }];
    }
    const distractors = shuffle(words.filter(other => other !== word && normalize(other.zh) !== normalize(word.zh))).slice(0, 3);
    if (distractors.length !== 3) return [];
    return [{ format: 'choice', prompt: word.zh, choices: shuffle([word, ...distractors]).map(item => item.en),
      word: word.en, answer: word.en }];
  }).slice(0, count);
}

export const spellAnswerCorrect = (question, answer) => normalize(answer) === normalize(question.answer);

export function advanceSpellRoom(room, action, now) {
  const { phase, index, deadline, remainingMs, seconds, questions } = room;
  const live = phase === 'question';
  if (action === 'start' && phase === 'lobby') return { ...room, phase: 'question', index: 0, deadline: now + seconds * 1000 };
  if (action === 'pause' && live && deadline > now) return { ...room, phase: 'paused', remainingMs: deadline - now, deadline: null };
  if (action === 'resume' && phase === 'paused') return { ...room, phase: 'question', deadline: now + remainingMs, remainingMs: null };
  if (action === 'extend' && live) return { ...room, deadline: Math.max(now, deadline) + 10000 };
  if (action === 'extend' && phase === 'paused') return { ...room, remainingMs: remainingMs + 10000 };
  if (action === 'reveal' && (live || phase === 'paused')) return { ...room, phase: 'revealed', closedAt: now, deadline: null, remainingMs: null };
  if (action === 'next' && phase === 'revealed') {
    if (index + 1 >= questions.length) return { ...room, phase: 'finished' };
    return { ...room, phase: 'question', index: index + 1, deadline: now + seconds * 1000, closedAt: null };
  }
  return null;
}

export function summarizeSpellRound(question, answers) {
  const distribution = {};
  const outcomes = {};
  for (const { key, answer } of answers) {
    const label = question.format === 'letter' ? normalize(answer) : answer;
    distribution[label] = (distribution[label] || 0) + 1;
    outcomes[key] = spellAnswerCorrect(question, answer);
  }
  return { word: question.word, prompt: question.prompt, submitted: answers.length,
    correct: Object.values(outcomes).filter(Boolean).length, distribution, outcomes };
}
