import TurndownService from 'turndown';

const turndown = new TurndownService({
  headingStyle: 'atx',
  hr: '---',
  bulletListMarker: '-',
  codeBlockStyle: 'fenced',
});

export function htmlToMarkdown(html = '') {
  return turndown.turndown(String(html)).trim();
}

/** Title as a leading H1, then the body. Empty documents export as an empty file. */
export function documentToMarkdown({ title, contentHtml }) {
  const heading = title?.trim() ? `# ${title.trim()}` : '';
  const body = htmlToMarkdown(contentHtml);
  const parts = [heading, body].filter(Boolean);
  return parts.length ? `${parts.join('\n\n')}\n` : '';
}

export function exportFileName(title, extension) {
  const slug = (title ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${slug || 'document'}${extension}`;
}

export function downloadMarkdown(document) {
  const blob = new Blob([documentToMarkdown(document)], {
    type: 'text/markdown;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const link = window.document.createElement('a');
  link.href = url;
  link.download = exportFileName(document.title, '.md');
  window.document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

// Content can arrive from the API, not only the editor, so the print copy is stripped
// of anything that could run script in the new window's origin.
const BLOCKED_TAGS =
  'script, style, iframe, object, embed, link, meta, base, form, img, svg, math, audio, video, source, track, canvas';

export function sanitizeHtml(html = '') {
  const parsed = new DOMParser().parseFromString(String(html), 'text/html');
  parsed.body.querySelectorAll(BLOCKED_TAGS).forEach((node) => node.remove());
  for (const element of parsed.body.querySelectorAll('*')) {
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.trim();
      if (name.startsWith('on') || name === 'srcdoc' || name === 'style') {
        element.removeAttribute(attribute.name);
      } else if (name === 'href' && /^(javascript|data|vbscript):/i.test(value)) {
        element.removeAttribute(attribute.name);
      }
    }
  }
  return parsed.body.innerHTML;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

const PRINT_STYLES = `
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 48px 56px;
    color: #1c1c1f;
    background: #fff;
    font: 15px/1.65 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }
  article { max-width: 760px; margin: 0 auto; }
  h1 { font-size: 28px; line-height: 1.25; margin: 0 0 20px; }
  h2 { font-size: 21px; margin: 28px 0 10px; }
  h3 { font-size: 17px; margin: 22px 0 8px; }
  p { margin: 10px 0; }
  ul, ol { margin: 10px 0; padding-left: 26px; }
  li p { margin: 2px 0; }
  blockquote { margin: 14px 0; padding-left: 14px; border-left: 3px solid #c9c9d1; color: #55555e; }
  code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 0.9em; background: #f2f2f5; padding: 1px 4px; border-radius: 4px; }
  pre { background: #f2f2f5; padding: 12px 14px; border-radius: 6px; overflow-x: auto; }
  pre code { background: none; padding: 0; }
  hr { border: none; border-top: 1px solid #d9d9e0; margin: 24px 0; }
  a { color: #4c3fd6; }
  @media print { body { padding: 0; } }
`;

export function buildPrintHtml({ title, contentHtml }) {
  const heading = title?.trim();
  return [
    '<!doctype html><html><head><meta charset="utf-8">',
    `<title>${escapeHtml(heading || 'Untitled document')}</title>`,
    `<style>${PRINT_STYLES}</style></head><body><article>`,
    heading ? `<h1>${escapeHtml(heading)}</h1>` : '',
    sanitizeHtml(contentHtml),
    '</article></body></html>',
  ].join('');
}

/** Opens a print-ready copy in a new window; returns false when the popup is blocked. */
export function printPdf(doc) {
  const printWindow = window.open('', '_blank', 'width=860,height=1000');
  if (!printWindow) return false;

  printWindow.document.open();
  printWindow.document.write(buildPrintHtml(doc));
  printWindow.document.close();
  printWindow.addEventListener('afterprint', () => printWindow.close());
  // Let the browser lay the page out before opening the print dialog.
  setTimeout(() => {
    printWindow.focus();
    printWindow.print();
  }, 150);
  return true;
}
