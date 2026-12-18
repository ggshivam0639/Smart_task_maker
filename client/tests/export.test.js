import { describe, it, expect } from 'vitest';
import {
  DOCUMENT_TEMPLATES,
  countWords,
  documentExcerpt,
  documentTitle,
  stripHtml,
} from '../src/lib/documents.js';
import {
  buildPrintHtml,
  documentToMarkdown,
  exportFileName,
  htmlToMarkdown,
  sanitizeHtml,
} from '../src/lib/export.js';

describe('document helpers', () => {
  it('counts words in plain text', () => {
    expect(countWords('  hello   world ')).toBe(2);
    expect(countWords('')).toBe(0);
    expect(countWords('one')).toBe(1);
  });

  it('keeps adjacent blocks apart when stripping html', () => {
    expect(stripHtml('<h2>Goals</h2><p>Ship the release</p>')).toBe('Goals Ship the release');
    expect(stripHtml('<p>One &amp; two</p><ul><li><p>Three</p></li></ul>')).toBe('One & two Three');
    expect(stripHtml('')).toBe('');
  });

  it('falls back to a placeholder title and truncates excerpts', () => {
    expect(documentTitle({ title: '  ' })).toBe('Untitled document');
    expect(documentTitle({ title: ' Plan ' })).toBe('Plan');
    expect(documentExcerpt('<p>abcdef</p>', 3)).toBe('abc…');
  });

  it('ships templates with usable html and titles', () => {
    expect(DOCUMENT_TEMPLATES.map((template) => template.id)).toEqual([
      'blank',
      'meeting',
      'project-brief',
      'weekly-plan',
    ]);
    for (const template of DOCUMENT_TEMPLATES) {
      expect(template.name).toBeTruthy();
      if (template.id === 'blank') expect(template.contentHtml).toBe('');
      else expect(stripHtml(template.contentHtml).length).toBeGreaterThan(0);
    }
  });
});

describe('markdown export', () => {
  it('converts tiptap html to markdown', () => {
    const markdown = htmlToMarkdown(
      '<h2>Goals</h2><p>Ship <strong>phase six</strong> and <em>relax</em>.</p><ul><li><p>One</p></li><li><p>Two</p></li></ul>',
    );

    expect(markdown).toContain('## Goals');
    expect(markdown).toContain('Ship **phase six** and _relax_.');
    expect(markdown).toMatch(/- +One/);
    expect(markdown).toMatch(/- +Two/);
  });

  it('converts headings, quotes, code and dividers', () => {
    const markdown = htmlToMarkdown(
      '<h1>Title</h1><blockquote><p>Quoted</p></blockquote><pre><code>const x = 1;</code></pre><hr>',
    );

    expect(markdown).toMatch(/^# Title/m);
    expect(markdown).toContain('> Quoted');
    expect(markdown).toContain('```');
    expect(markdown).toMatch(/^---$/m);
  });

  it('puts the title first and exports an empty document as an empty file', () => {
    expect(documentToMarkdown({ title: 'Launch plan', contentHtml: '<p>Ship it</p>' })).toBe(
      '# Launch plan\n\nShip it\n',
    );
    expect(documentToMarkdown({ title: '', contentHtml: '<p>Just body</p>' })).toBe('Just body\n');
    expect(documentToMarkdown({ title: '', contentHtml: '' })).toBe('');
  });

  it('builds a safe file name from the title', () => {
    expect(exportFileName('  Launch Plan: Q3!  ', '.md')).toBe('launch-plan-q3.md');
    expect(exportFileName('', '.md')).toBe('document.md');
    expect(exportFileName('---', '.md')).toBe('document.md');
  });
});

describe('pdf export html', () => {
  it('strips scripts, handlers and dangerous links from the print copy', () => {
    const html = sanitizeHtml(
      '<p onclick="steal()">Hi <script>alert(1)</script><a href="javascript:alert(1)">link</a><a href="https://example.com" style="color:red">ok</a></p>',
    );

    expect(html).not.toContain('script');
    expect(html).not.toContain('onclick');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('style=');
    expect(html).toContain('Hi');
    expect(html).toContain('link');
    expect(html).toContain('href="https://example.com"');
  });

  it('escapes the title and includes print styles and content', () => {
    const html = buildPrintHtml({
      title: '<b>Plan</b> & notes',
      contentHtml: '<h2>Goals</h2><p onclick="x()">Ship</p>',
    });

    expect(html).toContain('<title>&#60;b&#62;Plan&#60;/b&#62; &#38; notes</title>');
    expect(html).toContain('<h1>&#60;b&#62;Plan&#60;/b&#62; &#38; notes</h1>');
    expect(html).toContain('<h2>Goals</h2>');
    expect(html).not.toContain('onclick');
    expect(html).toContain('@media print');
  });
});
