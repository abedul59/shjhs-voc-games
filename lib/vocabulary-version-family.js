export const vocabularyPublisher = version => ['翰林', '康軒', '南一'].find(name => String(version || '').includes(name)) || '';

export const sharesGrammarBank = (selected, stored) => {
  const publisher = vocabularyPublisher(selected);
  return publisher ? vocabularyPublisher(stored) === publisher : selected === stored;
};
