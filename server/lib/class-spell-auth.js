import { createHmac, timingSafeEqual } from 'node:crypto';
import { canAccessSpecialClass, specialClassIdFromPermission } from '~/lib/admin-class-permissions';
import { defaultTeacherFeatureIds, migrateLegacyTeacherFeatureIds } from '~/lib/admin-feature-permissions';
import { findStudentForLogin } from '~/lib/student-identity';
import { classSeatLoginAllowed } from '~/lib/student-login-policy';
import { SPELL_FEATURE } from '~/lib/class-spell';

const duration = 8 * 60 * 60;
const cookie = role => `class_spell_${role}`;
const signature = value => createHmac('sha256', process.env.BLOB_READ_WRITE_TOKEN).update(value).digest('hex');
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export const spellPlayerKey = (code, id) => signature(`player:${code}:${id}`).slice(0, 32);

export function setSpellSession(event, role, session) {
  const payload = Buffer.from(JSON.stringify({ ...session, expires: Date.now() + duration * 1000 })).toString('base64url');
  setCookie(event, cookie(role), `${payload}.${signature(`${role}:${payload}`)}`, {
    path: '/api/class-spell', httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production' && !import.meta.dev,
    maxAge: duration
  });
}

export function getSpellSession(event, role) {
  const [payload, signed] = (getCookie(event, cookie(role)) || '').split('.');
  if (!payload || !signed || !/^[a-f0-9]{64}$/.test(signed) || !same(signed, signature(`${role}:${payload}`))) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return parsed.expires > Date.now() ? parsed : null;
  } catch { return null; }
}

export async function spellTeacher(db, password) {
  if (typeof password !== 'string' || !password || password.length > 128) return null;
  const admin = process.env.ADMIN_PASSWORD;
  if (admin && same(signature(`password:${admin}`), signature(`password:${password}`))) {
    return { id: 'site-admin', admin: true, classes: ['ALL'] };
  }
  const { data, error } = await db.from('teachers').select('id,allowed_classes').eq('password', password).maybeSingle();
  if (error || !data) return null;
  const settings = await db.from('teacher_admin_feature_settings').select('allowed_features').eq('id', 1).maybeSingle();
  if (settings.error) throw createError({ statusCode: 503, message: '暫時無法核對教師開放設定。' });
  const features = settings.data ? migrateLegacyTeacherFeatureIds(settings.data.allowed_features, []) : defaultTeacherFeatureIds;
  if (!features.includes(SPELL_FEATURE)) throw createError({ statusCode: 403, message: '此功能尚未對教師開放。' });
  return { id: String(data.id), classes: data.allowed_classes || [], admin: false };
}

export async function spellStudent(db, code, body, room) {
  const pin = String(body.pin ?? '').trim();
  const schoolStudentId = String(body.schoolId ?? '').trim();
  const className = String(body.className ?? '').trim();
  const seatNumber = String(body.seat ?? '').trim();
  if (!pin || pin.length > 80) return null;
  const settings = await db.from('system_settings').select('student_number_login_enabled,locked_units').eq('id', 1).single();
  const missingColumn = ['42703', 'PGRST204'].includes(settings.error?.code);
  if (settings.error && !missingColumn) throw createError({ statusCode: 503, message: '暫時無法核對學生登入設定。' });
  const official = /^\d{7,12}$/.test(schoolStudentId) && settings.data?.student_number_login_enabled === true;
  if (schoolStudentId && !official) return null;
  if (!official && (!/^\d{3}$/.test(className) || !/^\d{1,2}$/.test(seatNumber) || !classSeatLoginAllowed(className, settings.data))) return null;
  const { data, error } = await findStudentForLogin(db, {
    mode: official ? 'school_student_id' : 'class_seat', pin, schoolStudentId, className, seatNumber
  });
  if (error || !data) return null;
  const key = spellPlayerKey(code, data.student_id);
  return room.players.includes(key) ? { key, code } : null;
}

export async function spellRoster(db, teacher, target) {
  const special = specialClassIdFromPermission(target);
  const allowed = special ? canAccessSpecialClass(special, teacher.classes, teacher.admin)
    : /^\d{3}$/.test(target) && (teacher.admin || teacher.classes.includes('ALL') || teacher.classes.includes(target));
  if (!allowed) throw createError({ statusCode: 403, message: '沒有這個班級的開課權限。' });
  if (special) {
    const { data, error } = await db.from('special_class_members').select('student_id').eq('special_class_id', special).limit(101);
    if (error) throw createError({ statusCode: 503, message: '暫時無法讀取特殊班級。' });
    if (!data.length) return [];
    const roster = await db.from('students').select('student_id,class_name,seat_number,real_name').in('id', data.map(item => item.student_id))
      .order('class_name').order('seat_number').limit(101);
    if (roster.error) throw createError({ statusCode: 503, message: '暫時無法讀取班級名單。' });
    return roster.data;
  }
  const { data, error } = await db.from('students').select('student_id,class_name,seat_number,real_name')
    .eq('class_name', target).order('seat_number').limit(101);
  if (error) throw createError({ statusCode: 503, message: '暫時無法讀取班級名單。' });
  return data;
}
