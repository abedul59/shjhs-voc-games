export const vocabularyPublisher = version => ['翰林', '康軒', '南一'].find(name => String(version || '').includes(name)) || '';

export const isJuniorGrammarVersion = (version, volume = 'B1') =>
  Boolean(version) && !/國小|銜接/.test(String(version)) && /^B[1-6]$/.test(String(volume));

export const sharesGrammarBank = (selected, stored) => {
  if (!isJuniorGrammarVersion(selected) || !isJuniorGrammarVersion(stored)) return false;
  const publisher = vocabularyPublisher(selected);
  return publisher ? vocabularyPublisher(stored) === publisher : selected === stored;
};
