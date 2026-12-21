import { randomBytes, randomInt } from 'node:crypto';
import { BlobPreconditionFailedError } from '@vercel/blob';
import { serverSupabaseClient } from '#supabase/server';
import { advanceSpellRoom, makeSpellQuestions, SPELL_FEATURE, SPELL_OFFLINE_MS, SPELL_ROOM_CODE, spellAnswerCorrect, summarizeSpellRound } from '~/lib/class-spell';
import { CLASS_MOLES, MOLE_MODES, makeMoleQuestions } from '~/lib/class-moles';
import { resolveVocabularyUnits, resolveVocabularyVolumes } from '~/lib/vocabulary-catalog';
import { getSpellSession, setSpellSession, spellPlayerKey, spellRoster, spellStudent } from '../lib/class-spell-auth';
import { listSpellBlobs, putSpellBlob, readSpellAnswers, readSpellBlob, spellAnswersPath, spellPlayersPath, spellStatePath } from '../lib/class-spell-store';

const fail = (statusCode, message) => { throw createError({ statusCode, message }); };
const shuffle = items => {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index--) {
    const other = randomInt(index + 1);
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
};
const integer = (value, min, max) => Number.isInteger(value) && min <= value && value <= max;
const field = value => typeof value === 'string' ? value.trim().slice(0, 100) : '';
const roomSession = (event, role, code, game) => {
  const session = getSpellSession(event, role);
  if (!session || (role === 'student' && session.code !== code)) fail(401, '請重新驗證身分。');
  if (role === 'teacher') {
    const legacyRole = getCookie(event, 'isAdmin');
    const activeRole = session.admin ? ['superadmin', 'true'].includes(legacyRole) : legacyRole === 'teacher';
    if (!activeRole) fail(401, '請重新登入後台。');
  }
  if (role === 'teacher' && !session.admin && !session.features?.includes(game)) {
    fail(403, '管理員尚未開放這個班級遊戲。請聯絡管理員，開放後重新登入。');
  }
  return session;
};

async function createRoom(db, teacher, body, game) {
  const { count, missing, seconds, mode } = body;
  const moles = game === CLASS_MOLES;
  const [target, version, volume, unit] = [body.target, body.version, body.volume, body.unit].map(field);
  if (!target || !version || !volume || !unit || !integer(count, 4, 20) || (moles ? !Object.hasOwn(MOLE_MODES, mode) : !integer(missing, 0, Math.min(6, count - 1))) || !integer(seconds, 10, 90)) {
    fail(400, '請選擇班級、教材與有效的題數及每題時間。');
  }
  const [roster, vocabulary] = await Promise.all([
    spellRoster(db, teacher, target),
    db.from('vocabularies').select(moles ? 'en_us,example_en' : 'en_us,zh_tw').eq('version', version)
      .in('volume', resolveVocabularyVolumes(volume)).in('unit', resolveVocabularyUnits(unit)).limit(1000)
  ]);
  if (!roster.length || roster.length > 100) fail(400, '場次須有 1 至 100 位班級成員。');
  if (vocabulary.error) fail(503, '單字題庫暫時無法讀取。');
  const questions = moles ? makeMoleQuestions(vocabulary.data, count, mode, shuffle) : makeSpellQuestions(vocabulary.data, count, missing, shuffle);
  if (questions.length !== count) fail(400, `此範圍可用題目只有 ${questions.length} 題，請減少題數或擴大範圍。`);
  if (!moles && questions.filter(question => question.format === 'letter').length !== missing) {
    fail(400, '本範圍可用的缺字母題不足，請減少缺字母題數。');
  }
  const code = randomBytes(4).toString('hex').toUpperCase();
  const seats = roster.map(row => ({ key: spellPlayerKey(code, row.student_id), name: row.real_name, seat: row.seat_number, className: row.class_name }));
  const room = { game, mode: moles ? mode : null, code, owner: teacher.id, roster: seats, players: seats.map(seat => seat.key), target,
    lesson: { version, volume, unit }, questions: shuffle(questions), seconds, phase: 'lobby', index: -1, rounds: [],
    expiresAt: Date.now() + 8 * 60 * 60 * 1000 };
  await putSpellBlob(spellStatePath(code), room);
  return { code };
}

async function snapshot(room, session, role) {
  const { code, phase, index, deadline, remainingMs, questions, rounds, roster } = room;
  const question = questions[index];
  const exposed = phase === 'revealed' || phase === 'finished';
  const isTeacher = role === 'teacher';
  const isStudent = role === 'student';
  const now = Date.now();
  const state = { code, mode: room.mode, phase, index, count: questions.length, deadline, remainingMs, now,
    question: question && { format: question.format, prompt: question.prompt, clue: question.clue, choices: question.choices } };
  if (question?.audio && isStudent && phase === 'question' && deadline > now) state.question.audio = question.audio;
  if (question && exposed) state.question.word = question.word;
  if (isStudent) {
    const record = question && await readSpellBlob(spellAnswersPath(code, index) + session.key);
    const submitted = !!record && (!exposed || record.value.receivedAt <= room.closedAt);
    state.submitted = submitted;
    state.answer = exposed && submitted ? record.value.answer : null;
    state.correct = exposed && submitted ? spellAnswerCorrect(question, record.value.answer) : null;
    if (phase === 'finished') state.score = rounds.filter(round => round.outcomes[session.key] === true).length;
    return state;
  }
  const [players, submissions] = await Promise.all([
    listSpellBlobs(spellPlayersPath(code)),
    question ? listSpellBlobs(spellAnswersPath(code, index)) : []
  ]);
  state.joined = players.length;
  state.submittedCount = submissions.length;
  state.expected = roster.length;
  const summary = phase === 'finished' ? rounds[index]
    : phase === 'revealed' ? summarizeSpellRound(question, await readSpellAnswers(code, index, room.closedAt)) : null;
  if (summary) {
    state.submittedCount = summary.submitted;
    state.summary = { distribution: summary.distribution, correct: summary.correct, submitted: summary.submitted };
  }
  if (isTeacher) {
    const present = new Map(players.map(player => [player.key, player.uploadedAt]));
    const answered = new Set(submissions.map(answer => answer.key));
    state.students = roster.map(({ key, name, className, seat }) => ({
      name, className, seat, joined: present.has(key), online: present.has(key) && now - new Date(present.get(key)).getTime() < SPELL_OFFLINE_MS,
      submitted: summary ? Object.hasOwn(summary.outcomes, key) : answered.has(key),
      correct: summary?.outcomes[key] ?? null,
      score: (phase === 'revealed' ? [...rounds, summary] : rounds).filter(round => round.outcomes[key] === true).length
    }));
    if (phase === 'finished') {
      state.review = rounds.map(({ word, prompt, correct, submitted }) => ({ word, prompt, correct, submitted }))
        .sort((a, b) => (b.submitted - b.correct) - (a.submitted - a.correct));
    }
  }
  return state;
}

export default defineEventHandler(async event => {
  setResponseHeader(event, 'Cache-Control', 'no-store');
  if (!process.env.BLOB_READ_WRITE_TOKEN) fail(503, '全班解咒的私人儲存尚未啟用。');
  const isRead = getMethod(event) === 'GET';
  if (!isRead) assertMethod(event, 'POST');
  const body = isRead ? getQuery(event) : (await readBody(event) || {});
  const code = field(body.code).toUpperCase();
  const action = isRead ? 'status' : body.action;
  const game = body.game === CLASS_MOLES ? CLASS_MOLES : SPELL_FEATURE;
  const role = body.role === 'teacher' ? 'teacher' : body.role === 'screen' ? 'screen' : 'student';

  if (action === 'teacher-session') {
    const teacher = roomSession(event, 'teacher', '', game);
    return { ...teacher, id: undefined };
  }
  if (action === 'create') return createRoom(await serverSupabaseClient(event), roomSession(event, 'teacher', '', game), body, game);

  if (!SPELL_ROOM_CODE.test(code)) fail(400, '請輸入八碼房間代碼。');
  const stored = await readSpellBlob(spellStatePath(code));
  const room = stored?.value;
  if (!room || (room.game || SPELL_FEATURE) !== game || room.expiresAt < Date.now()) fail(404, '房間不存在或已過期。');
  if (action === 'join') {
    const participant = await spellStudent(await serverSupabaseClient(event), code, body, room);
    if (!participant) fail(403, '帳號驗證失敗、登入方式不符或不在這個班級名單。');
    await putSpellBlob(spellPlayersPath(code) + participant.key, {}, { allowOverwrite: true });
    setSpellSession(event, 'student', participant);
    return snapshot(room, participant, 'student');
  }

  if (role === 'screen') {
    if (action !== 'status') fail(403, '投影畫面只提供查看。');
    return snapshot(room, null, 'screen');
  }
  const session = roomSession(event, role, code, game);
  if (role === 'student') {
    if (action === 'status') return snapshot(room, session, role);
    if (action === 'heartbeat') {
      if (room.phase !== 'finished') await putSpellBlob(spellPlayersPath(code) + session.key, {}, { allowOverwrite: true });
      return { ok: true };
    }
    if (action !== 'answer') fail(403, '學生只能提交自己的答案。');
    if (body.index !== room.index || room.phase !== 'question' || Date.now() >= room.deadline) fail(409, '這一題目前不收答案。');
    const question = room.questions[room.index];
    const answer = field(body.answer);
    if (question.format === 'choice' ? !question.choices.includes(answer) : !/^[a-z]$/i.test(answer)) fail(400, '請選一個選項或填入一個英文字母。');
    const path = spellAnswersPath(code, room.index) + session.key;
    try {
      await putSpellBlob(path, { answer, receivedAt: Date.now() });
    } catch (error) {
      // An identical answer may be retried after the client loses the response.
      const saved = await readSpellBlob(path);
      if (saved?.value?.answer === answer) return { submitted: true };
      if (saved) fail(409, '這一題已經交卷。');
      throw error;
    }
    return { submitted: true };
  }

  if (session.id !== room.owner && !session.admin) fail(403, '只有開課教師能管理這個房間。');
  if (action === 'status') return snapshot(room, session, role);
  const next = advanceSpellRoom(room, action, Date.now());
  if (!next) fail(409, '房間狀態已變更或這個操作目前無法執行。');
  if (action === 'next') {
    const question = room.questions[room.index];
    next.rounds = [...room.rounds, summarizeSpellRound(question, await readSpellAnswers(code, room.index, room.closedAt))];
  }
  try {
    await putSpellBlob(spellStatePath(code), next, { ifMatch: stored.etag });
  } catch (error) {
    if (error instanceof BlobPreconditionFailedError) fail(409, '其他視窗已更新房間，請重新讀取。');
    throw error;
  }
  return snapshot(next, session, role);
});
