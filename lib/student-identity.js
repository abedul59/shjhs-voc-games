// 遊戲紀錄使用 students.student_id；正式學號與班級座號只用來找到同一筆學生資料。
// 710 班不參與這次正式學號過渡；保留既有班級座號資料與登入方式。
export const phaseOneSchoolIdClasses = Array.from({ length: 9 }, (_, index) => String(701 + index));

export const findStudentForLogin = (supabase, { mode, pin, className, seatNumber, schoolStudentId }) => {
  let query = supabase.from('students').select('*').eq('pin_code', pin);
  if (mode === 'school_student_id') {
    query = query.eq('school_student_id', schoolStudentId).in('class_name', phaseOneSchoolIdClasses);
  } else {
    // 舊名單可能把座號存成「01」；同時接受「1」與「01」。
    const normalizedSeat = String(Number(seatNumber));
    query = query.eq('class_name', className).in('seat_number', [...new Set([normalizedSeat, normalizedSeat.padStart(2, '0')])]);
  }
  return query.maybeSingle();
};
