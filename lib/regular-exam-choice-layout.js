export const choiceLayout = (question, fallback = 'one') => ['four', 'two', 'one'].includes(question?.choiceLayout)
  ? question.choiceLayout : fallback;

export const choiceColumnCount = (question, fallback = 'one') => ({ four: 4, two: 2, one: 1 })[choiceLayout(question, fallback)];
