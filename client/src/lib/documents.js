export const DOCUMENT_TEMPLATES = [
  {
    id: 'blank',
    name: 'Blank',
    description: 'An empty page.',
    title: '',
    contentHtml: '',
  },
  {
    id: 'meeting',
    name: 'Meeting notes',
    description: 'Attendees, agenda, decisions and action items.',
    title: 'Meeting notes',
    contentHtml:
      '<h2>Attendees</h2><ul><li><p></p></li></ul><h2>Agenda</h2><ol><li><p></p></li></ol><h2>Decisions</h2><ul><li><p></p></li></ul><h2>Action items</h2><ul><li><p></p></li></ul>',
  },
  {
    id: 'project-brief',
    name: 'Project brief',
    description: 'Overview, goals, scope and timeline.',
    title: 'Project brief',
    contentHtml:
      '<h2>Overview</h2><p></p><h2>Goals</h2><ul><li><p></p></li></ul><h2>Scope</h2><p></p><h2>Timeline</h2><p></p>',
  },
  {
    id: 'weekly-plan',
    name: 'Weekly plan',
    description: 'Top priorities for the week plus notes.',
    title: 'Weekly plan',
    contentHtml: '<h2>Top priorities</h2><ol><li><p></p></li><li><p></p></li><li><p></p></li></ol><h2>Notes</h2><p></p>',
  },
];

/** Plain text from TipTap HTML — only used for counts and excerpts. */
export function stripHtml(html = '') {
  // Every tag becomes a space so adjacent blocks ("<p>One</p><p>Two</p>") stay two words.
  const spaced = String(html).replace(/<[^>]*>/g, ' ');
  const parsed = new DOMParser().parseFromString(spaced, 'text/html');
  return (parsed.body.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function countWords(text = '') {
  const trimmed = text.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function documentTitle(document) {
  return document.title?.trim() || 'Untitled document';
}

export function documentExcerpt(html = '', length = 110) {
  const text = stripHtml(html);
  return text.length > length ? `${text.slice(0, length)}…` : text;
}
