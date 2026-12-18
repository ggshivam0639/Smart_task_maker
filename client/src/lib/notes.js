export const MAX_TAGS = 10;

/** Split the comma-separated tag box into the array the API stores. */
export function parseTags(value = '') {
  const tags = value
    .split(',')
    .map((tag) => tag.trim().toLowerCase())
    .filter(Boolean);
  return [...new Set(tags)].slice(0, MAX_TAGS);
}

export function noteTitle(note) {
  return note.title?.trim() || 'Untitled note';
}

export function noteExcerpt(content = '', length = 110) {
  const text = content.replace(/\s+/g, ' ').trim();
  return text.length > length ? `${text.slice(0, length)}…` : text;
}
