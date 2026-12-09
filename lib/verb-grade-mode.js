export const isVerbGrade = grade => Number(grade) === 8 || Number(grade) === 9;
export const needsPastParticiple = grade => Number(grade) === 9;
export const verbGradeLabel = grade => Number(grade) === 9 ? '九年級（三態變化）' : '八年級（原形與過去式）';
export const verbQuestionPoints = (grade, pastCorrect, participleCorrect) =>
  (pastCorrect ? (needsPastParticiple(grade) ? 5 : 10) : 0)
  + (needsPastParticiple(grade) && participleCorrect ? 5 : 0);
