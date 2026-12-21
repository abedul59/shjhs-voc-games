const NOTES_PREFIX = 'law-notes:v1\n';

export function readLawNotes(value) {
  if (!value) return [];
  if (value.startsWith(NOTES_PREFIX)) {
    try {
      const notes = JSON.parse(value.slice(NOTES_PREFIX.length));
      if (Array.isArray(notes) && notes.every(note => typeof note === 'string')) return notes;
    } catch {
      // Treat a malformed record as legacy text so it can still be edited.
    }
  }
  return [value];
}

export function writeLawNotes(notes) {
  const filled = notes.filter(note => note.trim());
  if (filled.length === 0) return '';
  if (filled.length === 1 && !filled[0].startsWith(NOTES_PREFIX)) return filled[0];
  return NOTES_PREFIX + JSON.stringify(filled);
}

export function displayLawNotes(value) {
  return readLawNotes(value).join('\n\n');
}
