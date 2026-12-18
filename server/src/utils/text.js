const ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  '#39': "'",
  nbsp: ' ',
};

/** Plain text from TipTap HTML, used for search and excerpts — never rendered. */
export function htmlToText(html = '') {
  return html
    .replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(#39|amp|lt|gt|quot|nbsp);/g, (_, entity) => ENTITIES[entity])
    .replace(/\s+/g, ' ')
    .trim();
}

/** Single-line excerpt of plain text, used in prompts and search results. */
export function excerpt(text = '', length = 140) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  return clean.length > length ? `${clean.slice(0, length)}…` : clean;
}

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/**
 * Conservative cleanup for AI-generated HTML before it is stored or shown.
 * Keeps simple formatting tags, drops active content and event handlers.
 */
export function sanitizeBasicHtml(html = '') {
  return String(html)
    .replace(/<(script|style|iframe|object|embed|form|svg|math|link|meta|base)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|form|svg|math|link|meta|base|img|input|button|textarea|select)\b[^>]*\/?>/gi, '')
    .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+style\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s+(?:href|src|action)\s*=\s*(?:"\s*(?:javascript|data|vbscript):[^"]*"|'\s*(?:javascript|data|vbscript):[^']*')/gi, '');
}
