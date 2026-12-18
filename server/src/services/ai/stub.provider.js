import { addDaysToDateString, localDateInTimeZone, weekdayOfDateString, zonedTimeToUtc } from '../../utils/dates.js';
import { escapeHtml } from '../../utils/text.js';
import { featureAnswer } from './features.js';

const PRIORITY_RANK = { low: 1, medium: 2, high: 3, urgent: 4 };
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

const STUB_NOTE = '_Demo provider: deterministic reply from the built-in stub._';

const URGENT_RE = /\b(?:urgent(?:ly)?|asap|as soon as possible|critical|immediately)\b/i;
const HIGH_RE = /\b(?:high(?:[- ]priority)?|important|top priority)\b/i;
const LOW_RE = /\b(?:low(?:[- ]priority)?|someday|whenever|eventually|nice to have)\b/i;

const PREFIX_RE =
  /^\s*(?:[-*•]\s*|\d+[.)]\s*|\[[ xX]?\]\s*)*(?:(?:please|pls)\s+)?(?:(?:remind\s+me|remember)\s+to\s+|(?:to[- ]?do|task)\s*:?\s+|don't\s+forget\s+to\s+)?/i;

const ACTION_VERB_RE =
  /^(?:call|email|e-mail|send|write|finish|complete|review|buy|book|pay|schedule|prepare|fix|update|create|submit|clean|plan|draft|reply|ask|follow\s+up|remind|order|return|renew|check|meet|contact|confirm|cancel|deliver|ship|file|sign|test|deploy|research|organi[sz]e|read|study|set\s+up|pick\s+up|print|upload|share|invite|request|apply|register)\b/i;

function truncate(text, max) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

function dueAt(dateString, time, timezone) {
  return zonedTimeToUtc(dateString, time, timezone).toISOString();
}

/** Strip a relative or explicit deadline phrase and return the UTC due instant (17:00 local by default). */
function stripDuePhrase(text, nowDate, timezone) {
  const today = localDateInTimeZone(nowDate, timezone);
  let rest = text;

  const explicit = rest.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
  if (explicit) {
    const parsed = new Date(`${explicit[0]}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === explicit[0]) {
      return { rest: rest.replace(explicit[0], ' '), dueDate: dueAt(explicit[0], '17:00', timezone) };
    }
  }

  const inDays = rest.match(/\bin\s+(\d{1,3})\s+(days?|weeks?)\b/i);
  if (inDays) {
    const days = Number(inDays[1]) * (/^week/i.test(inDays[2]) ? 7 : 1);
    return {
      rest: rest.replace(inDays[0], ' '),
      dueDate: dueAt(addDaysToDateString(today, days), '17:00', timezone),
    };
  }

  const relative = rest.match(/\b(tonight|today|tomorrow|next\s+week|end\s+of\s+day|eod)\b/i);
  if (relative) {
    const word = relative[1].toLowerCase().replace(/\s+/g, ' ');
    const map = {
      tonight: [0, '20:00'],
      today: [0, '17:00'],
      'end of day': [0, '17:00'],
      eod: [0, '17:00'],
      tomorrow: [1, '17:00'],
      'next week': [7, '17:00'],
    };
    const [offset, time] = map[word];
    return {
      rest: rest.replace(relative[0], ' '),
      dueDate: dueAt(addDaysToDateString(today, offset), time, timezone),
    };
  }

  const weekday = rest.match(
    /\b(?:(next|this|on|by)\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/i,
  );
  if (weekday) {
    const target = WEEKDAYS.indexOf(weekday[2].toLowerCase());
    let delta = (target - weekdayOfDateString(today) + 7) % 7;
    if (delta === 0 && /^next$/i.test(weekday[1] ?? '')) delta = 7;
    return {
      rest: rest.replace(weekday[0], ' '),
      dueDate: dueAt(addDaysToDateString(today, delta), '17:00', timezone),
    };
  }

  return { rest, dueDate: null };
}

function cleanupTitle(text) {
  return text
    .replace(/\(\s*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[\s:;,.–—-]+/, '')
    .replace(/[\s:;,–—-]+$/, '')
    .trim();
}

function parseTask(raw, nowDate, timezone, { requireActionable = false } = {}) {
  let segment = String(raw ?? '').trim();
  if (!segment) return null;

  if (requireActionable) {
    const checkbox = /^(?:[-*•]\s*)?\[( |x|X)\]\s+(.+)$/.exec(segment);
    if (checkbox) {
      if (checkbox[1].toLowerCase() === 'x') return null;
      segment = checkbox[2];
    } else {
      const explicit = /^(?:[-*•]\s*)?(?:todo|task|to-do|action item)\s*[:\-]\s*(.+)$/i.exec(segment);
      if (explicit) {
        segment = explicit[1];
      } else {
        const plain = segment.replace(/^(?:[-*•]|\d+[.)])\s+/, '');
        if (!ACTION_VERB_RE.test(plain)) return null;
        segment = plain;
      }
    }
  }

  const original = segment.replace(/\s+/g, ' ').trim();
  if (!original) return null;

  const due = stripDuePhrase(original, nowDate, timezone);
  let priority = 'medium';
  if (URGENT_RE.test(due.rest)) priority = 'urgent';
  else if (HIGH_RE.test(due.rest)) priority = 'high';
  else if (LOW_RE.test(due.rest)) priority = 'low';

  let rest = due.rest
    .replace(new RegExp(URGENT_RE.source, 'gi'), ' ')
    .replace(new RegExp(HIGH_RE.source, 'gi'), ' ')
    .replace(new RegExp(LOW_RE.source, 'gi'), ' ');
  if (due.dueDate) rest = rest.replace(/\b(?:on|by|at|for|before|due|from|in)\s*$/i, ' ');

  const stripped = rest.replace(PREFIX_RE, '');
  const title = cleanupTitle(stripped) || cleanupTitle(original);
  // Punctuation or filler alone is not a task.
  if (!title || !/[\p{L}\p{N}]/u.test(title)) return null;

  return {
    title: truncate(title, 200),
    description: '',
    priority,
    dueDate: due.dueDate,
    subtasks: [],
  };
}

function splitCandidates(message) {
  return String(message ?? '')
    .split(/\r?\n|;|(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

export function extractTasks(message, now, timezone = 'UTC') {
  const nowDate = new Date(now);
  const tasks = [];
  for (const candidate of splitCandidates(message)) {
    const task = parseTask(candidate, nowDate, timezone);
    if (task) tasks.push(task);
    if (tasks.length >= 20) break;
  }
  return tasks;
}

function noteCandidates(content) {
  const out = [];
  for (const rawLine of String(content ?? '').split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^#{1,6}\s/.test(line)) continue;
    if (/^(?:[-*•]\s*)?\[( |x|X)\]\s+/.test(line)) {
      if (/^(?:[-*•]\s*)?\[[xX]\]/.test(line)) continue;
      out.push(line);
    } else {
      for (const sentence of line.split(/(?<=[.!?])\s+/)) {
        if (sentence.trim()) out.push(sentence.trim());
      }
    }
  }
  return out;
}

function convertNotes({ notes = [], now, timezone }) {
  const nowDate = new Date(now);
  const tasks = [];
  const seen = new Set();
  for (const note of notes) {
    for (const candidate of noteCandidates(note.content)) {
      const task = parseTask(candidate, nowDate, timezone, { requireActionable: true });
      if (!task) continue;
      const key = task.title.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      tasks.push({ ...task, sourceNoteTitle: truncate(note.title, 100) || 'Untitled note' });
      if (tasks.length >= 20) return tasks;
    }
  }
  return tasks;
}

function breakdownSteps(title) {
  const t = truncate(title, 80) || 'this task';
  return [
    `Clarify what "done" looks like for "${t}"`,
    `List the information, materials and people "${t}" needs`,
    `Split "${t}" into one small first step and schedule it`,
    `Do the focused work for "${t}" in 25–45 minute blocks`,
    `Review "${t}", fix any gaps and mark it complete`,
  ];
}

function cleanTopic(message) {
  const text = String(message ?? '').replace(/\s+/g, ' ').trim();
  const stripped = text
    .replace(
      /^(?:please\s+)?(?:write|create|make|draft|generate|prepare)\s+(?:me\s+)?(?:a\s+|an\s+|some\s+)?(?:short\s+|quick\s+|detailed\s+|brief\s+)?(?:note|document|doc|summary|report)\s*(?:about|on|for|covering|regarding)?\s*:?\s*/i,
      '',
    )
    .replace(/^(?:note|document|doc)\s+(?:about|on|for|covering|regarding)\s+/i, '')
    .trim();
  return stripped || text;
}

function titleFromTopic(topic, fallback) {
  const words = String(topic)
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .slice(0, 8)
    .join(' ')
    .replace(/[.,;:!?]+$/, '');
  if (!words) return fallback;
  const titled = words.charAt(0).toUpperCase() + words.slice(1);
  return titled.length > 120 ? `${titled.slice(0, 119).trimEnd()}…` : titled;
}

function makeNote({ message }) {
  const topic = cleanTopic(message) || 'Quick note';
  const title = titleFromTopic(topic, 'Quick note');
  const focus = String(message ?? '').replace(/\s+/g, ' ').trim() || topic;
  const t = truncate(topic, 200);
  const content = [
    `# ${title}`,
    '',
    `> ${truncate(focus, 300)}`,
    '',
    '## Key points',
    `- Topic: ${t}`,
    '- What matters most, and why.',
    '- Decisions, numbers and names worth remembering.',
    '',
    '## Open questions',
    '- What is still unclear?',
    '- Who needs to weigh in?',
    '',
    '## Next steps',
    '- [ ] Add the specifics you already know.',
    '- [ ] Review and act on this note.',
  ].join('\n');
  return { title, content };
}

function makeDocument({ message }) {
  const topic = cleanTopic(message) || 'Untitled topic';
  const title = titleFromTopic(topic, 'Untitled document');
  const t = escapeHtml(truncate(topic, 200));
  const contentHtml = [
    `<h1>${escapeHtml(title)}</h1>`,
    `<p>This draft covers ${t}. It was generated by the assistant and is ready for your edits.</p>`,
    '<h2>Overview</h2>',
    `<p>${t} sets the direction for the work that follows. Use this section to add context, scope and constraints.</p>`,
    '<ul>',
    `<li><strong>Goal:</strong> what done looks like for ${t}.</li>`,
    '<li><strong>Scope:</strong> what is included and what is not.</li>',
    '<li><strong>Owners:</strong> who does what, and by when.</li>',
    '</ul>',
    '<h2>Key details</h2>',
    `<p>Add the facts, figures and decisions that support ${t}. Keep each paragraph focused on one idea.</p>`,
    '<h2>Next steps</h2>',
    '<ol><li>Confirm the goal and scope.</li><li>Assign owners and dates.</li><li>Review progress and update this document.</li></ol>',
  ].join('');
  return { title, contentHtml };
}

const SUMMARY_WORD_LIMIT = 45;
const DETAILED_WORD_LIMIT = 160;
const SIMPLE_WORD_LIMIT = 70;

function wordCount(text) {
  return String(text ?? '').trim().split(/\s+/).filter(Boolean).length;
}

function limitWords(text, max) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length <= max) return String(text ?? '').trim();
  return `${words.slice(0, max).join(' ').replace(/[,;:.\s]+$/, '')}.`;
}

function summarySentences(source) {
  return String(source ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function splitListItems(text) {
  const parts = String(text ?? '')
    .replace(/[.!?]+$/, '')
    .split(/\s*,\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  const tail = parts.pop() ?? '';
  return [...parts, ...tail.split(/\s+and\s+/i).map((part) => part.trim()).filter(Boolean)];
}

function joinList(items) {
  if (items.length <= 1) return items[0] ?? '';
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

function humanLike(phrase) {
  const clean = String(phrase ?? '').trim();
  return /\bhuman\b/i.test(clean) ? clean.replace(/\bhuman\b/i, 'human-like') : clean;
}

function compressShortSentence(sentence) {
  return String(sentence ?? '')
    .replace(/\bis a branch of\b/i, 'is a field of')
    .replace(
      /\bthat focuses on developing machines capable of performing tasks that (?:normally |usually |typically )?require ([^.,;]+)/i,
      (match, need) => `that enables machines to perform tasks requiring ${humanLike(need)}`,
    )
    .replace(/\bcapable of performing\b/i, 'able to perform')
    .replace(/\bnormally require\b/i, 'usually require');
}

function mergeTaskListIntoPrevious(previous, next) {
  if (!/\benables machines to perform tasks\b/i.test(previous)) return null;
  const match = String(next ?? '').match(/^These tasks include\s+(.+?)\.?$/i);
  if (!match) return null;
  const items = splitListItems(match[1]);
  if (items.length < 2) return null;
  const example = joinList(items.slice(0, 3));
  return `${previous.replace(/[.\s]+$/, '')}, such as ${example}.`;
}

function shortSummary(sentences) {
  const selected = [];
  for (let index = 0; index < sentences.length && selected.length < 3; index += 1) {
    const compressed = compressShortSentence(sentences[index]);
    const merged = index + 1 < sentences.length ? mergeTaskListIntoPrevious(compressed, sentences[index + 1]) : null;
    if (merged) {
      selected.push(merged);
      index += 1;
    } else {
      selected.push(compressed);
    }
  }
  let out = selected.join(' ');
  if (wordCount(out) > SUMMARY_WORD_LIMIT) out = limitWords(out, SUMMARY_WORD_LIMIT);
  return out.replace(/([^.!?])$/, '$1.');
}

function detailedSummary(sentences) {
  const out = sentences.slice(0, 6).join(' ');
  return limitWords(out, DETAILED_WORD_LIMIT);
}

function bulletSummary(sentences) {
  const items = sentences.slice(0, 5).map((sentence) => {
    const clean = limitWords(sentence.replace(/[.!?]+$/, ''), 30).replace(/[.\s]+$/, '');
    return `- ${clean}`;
  });
  return items.join('\n').slice(0, 4000);
}

function simplifyLanguage(text) {
  return String(text ?? '')
    .replace(/\bis a branch of\b/i, 'is a part of')
    .replace(
      /\bthat focuses on developing machines capable of performing tasks that (?:normally |usually |typically )?require ([^.,;]+)/i,
      (match, need) => `that builds machines able to do tasks that usually need ${need.trim().replace(/\bhuman intelligence\b/i, 'human intelligence')}`,
    )
    .replace(/\bcapable of\b/gi, 'able to')
    .replace(/\butili[sz]e\b/gi, 'use')
    .replace(/\bapproximately\b/gi, 'about')
    .replace(/\bnumerous\b/gi, 'many')
    .replace(/\bprior to\b/gi, 'before')
    .replace(/\bsufficient\b/gi, 'enough')
    .replace(/\badditional\b/gi, 'more')
    .replace(/\bdemonstrates\b/gi, 'shows')
    .replace(/\bfacilitates\b/gi, 'helps')
    .replace(/\bindividuals\b/gi, 'people')
    .replace(/\bproblem-solving\b/gi, 'solving problems')
    .replace(/\brecognizing patterns\b/gi, 'spotting patterns');
}

function simpleSummary(sentences) {
  const out = sentences.slice(0, 3).map(simplifyLanguage).join(' ');
  return limitWords(out, SIMPLE_WORD_LIMIT);
}

function academicSummary(sentences) {
  const out = sentences
    .slice(0, 3)
    .map((sentence) =>
      sentence
        .replace(/\bis a branch of\b/i, 'is a subfield of')
        .replace(/\bthat focuses on developing\b/i, 'that is concerned with the development of')
        .replace(/\bcapable of performing tasks that normally require\b/i, 'able to execute tasks that typically require')
        .replace(/\bThese tasks include\b/i, 'These tasks encompass')
        .replace(/\bfocuses on\b/i, 'is concerned with')
        .replace(/\bnormally\b/gi, 'typically')
        .replace(/\brecognizing patterns\b/i, 'pattern recognition'),
    )
    .join(' ');
  return limitWords(out, 90);
}

// shortcut: the built-in stub summarizes extractively with phrase compression and no outside
// facts; live providers give true abstractive summaries for arbitrary or very long text.
export function summarizeText(source, variant = 'short') {
  const clean = String(source ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return 'Nothing to summarize.';
  const sentences = summarySentences(clean);
  if (!sentences.length) return 'Nothing to summarize.';
  let summary;
  switch (variant) {
    case 'detailed':
      summary = detailedSummary(sentences);
      break;
    case 'bullets':
      summary = bulletSummary(sentences);
      break;
    case 'simple':
      summary = simpleSummary(sentences);
      break;
    case 'academic':
      summary = academicSummary(sentences);
      break;
    case 'short':
    default:
      summary = shortSummary(sentences);
      break;
  }
  return summary.slice(0, 4000);
}

function formatTime(minutes) {
  const hh = String(Math.floor(minutes / 60)).padStart(2, '0');
  const mm = String(minutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

function buildSchedule({ date, timezone, tasks = [] }) {
  const ordered = [...tasks].sort(
    (a, b) =>
      (PRIORITY_RANK[b.priority] ?? 2) - (PRIORITY_RANK[a.priority] ?? 2) ||
      String(a.dueDate ?? '9999').localeCompare(String(b.dueDate ?? '9999')) ||
      String(a.title).localeCompare(String(b.title)),
  );

  const blocks = [];
  let minutes = 9 * 60;
  const dayEnd = 18 * 60;
  const lunchStart = 12 * 60;
  const lunchEnd = 13 * 60;

  for (const task of ordered) {
    const duration = (PRIORITY_RANK[task.priority] ?? 2) >= 3 ? 60 : 45;
    if (minutes < lunchEnd && minutes + duration > lunchStart) minutes = lunchEnd;
    if (minutes + duration > dayEnd) break;
    blocks.push({ start: formatTime(minutes), end: formatTime(minutes + duration), title: truncate(task.title, 200) });
    minutes += duration + 15;
  }

  let notes;
  if (tasks.length === 0) {
    notes = `No open tasks to schedule for ${date}. Add tasks first, or extract some with Plan → Tasks.`;
  } else if (blocks.length < tasks.length) {
    notes = `${blocks.length} of ${tasks.length} open tasks fit between 09:00 and 18:00 (${timezone}). The rest stay unscheduled for another day.`;
  } else {
    notes = `All ${blocks.length} open tasks fit between 09:00 and 18:00 (${timezone}), with 45–60 minute focus blocks and 15 minute gaps.`;
  }
  return { blocks, notes };
}

function withStubNote(lines) {
  return [...lines, '', STUB_NOTE].join('\n').slice(0, 8000);
}

function dueDateLabel(task, timezone) {
  return task.dueDate ? localDateInTimeZone(new Date(task.dueDate), timezone) : null;
}

function taskLine(task, timezone) {
  const due = dueDateLabel(task, timezone);
  const meta = [task.priority, task.status?.replace('_', ' '), due ? `due ${due}` : null]
    .filter(Boolean)
    .join(', ');
  return `- **${task.title}**${meta ? ` — ${meta}` : ''}`;
}

function answerWorkspace(data, { timezone, today }) {
  switch (data?.type) {
    case 'open_task_count': {
      const count = data.total;
      const lines = [
        `You currently have **${count} open task${count === 1 ? '' : 's'}** — ${data.pending} pending and ${data.inProgress} in progress.`,
      ];
      if (!count) lines.push('', 'Nothing is waiting on you right now.');
      return lines;
    }

    case 'open_tasks': {
      if (!data.total) return ['You have no open tasks right now.'];
      const lines = [`You have **${data.total} open task${data.total === 1 ? '' : 's'}**:`, ''];
      for (const task of data.tasks) lines.push(taskLine(task, timezone));
      if (data.total > data.tasks.length) {
        lines.push('', `Showing ${data.tasks.length} of ${data.total} open tasks.`);
      }
      return lines;
    }

    case 'tasks_due_tomorrow':
    case 'tasks_due_today': {
      const when = data.type === 'tasks_due_tomorrow' ? 'tomorrow' : 'today';
      if (!data.tasks.length) return [`No open tasks are due ${when} (${data.date}).`];
      const lines = [
        `You have **${data.tasks.length} open task${data.tasks.length === 1 ? '' : 's'} due ${when} (${data.date})**:`,
        '',
      ];
      for (const task of data.tasks) lines.push(taskLine(task, timezone));
      return lines;
    }

    case 'overdue_tasks': {
      if (!data.total) return ['You have no overdue open tasks.'];
      const lines = [`You have **${data.total} overdue open task${data.total === 1 ? '' : 's'}**:`, ''];
      for (const task of data.tasks) lines.push(taskLine(task, timezone));
      if (data.total > data.tasks.length) {
        lines.push('', `Showing ${data.tasks.length} of ${data.total} overdue tasks.`);
      }
      return lines;
    }

    case 'completed_tasks': {
      if (!data.total) return ['You have not completed any tasks yet.'];
      const lines = [`You have completed **${data.total} task${data.total === 1 ? '' : 's'}** in total.`];
      if (data.tasks.length) {
        lines.push('', 'Most recently completed:', '');
        for (const task of data.tasks) lines.push(`- **${task.title}**`);
        if (data.total > data.tasks.length) {
          lines.push('', `Showing the ${data.tasks.length} most recent completed tasks.`);
        }
      }
      return lines;
    }

    case 'notes_summary': {
      if (!data.total) return ['You have no notes to summarize yet.'];
      const lines = [`Summary of your **${data.total} most recent note${data.total === 1 ? '' : 's'}**:`, ''];
      for (const note of data.notes) {
        lines.push(`- **${note.title}:** ${summarizeText(note.content, 'short')}`);
      }
      return lines;
    }

    case 'notes_search': {
      if (data.query) {
        if (!data.total) return [`No notes in your workspace matched "${data.query}".`];
        const lines = [
          `I found **${data.total} note${data.total === 1 ? '' : 's'}** matching "${data.query}":`,
          '',
        ];
        for (const note of data.notes) {
          lines.push(`- **${note.title}**${note.excerpt ? ` — ${note.excerpt}` : ''}`);
        }
        if (data.total > data.notes.length) {
          lines.push('', `Showing ${data.notes.length} of ${data.total} matching notes.`);
        }
        return lines;
      }
      if (!data.total) return ['You have no notes yet. Create one in Notes.'];
      const lines = [`You have **${data.total} note${data.total === 1 ? '' : 's'}**. Most recently updated:`, ''];
      for (const note of data.notes) {
        lines.push(`- **${note.title}**${note.excerpt ? ` — ${note.excerpt}` : ''}`);
      }
      if (data.total > data.notes.length) {
        lines.push('', `Showing ${data.notes.length} of ${data.total} notes.`);
      }
      return lines;
    }

    case 'documents_list': {
      if (data.query) {
        if (!data.total) return [`No documents in your workspace matched "${data.query}".`];
        const lines = [
          `I found **${data.total} document${data.total === 1 ? '' : 's'}** matching "${data.query}":`,
          '',
        ];
        for (const document of data.documents) {
          lines.push(`- **${document.title}**${document.excerpt ? ` — ${document.excerpt}` : ''}`);
        }
        if (data.total > data.documents.length) {
          lines.push('', `Showing ${data.documents.length} of ${data.total} matching documents.`);
        }
        return lines;
      }
      if (!data.total) return ['You have no documents yet. Create one in Documents.'];
      const lines = [
        `You have **${data.total} document${data.total === 1 ? '' : 's'}**. Most recently updated:`,
        '',
      ];
      for (const document of data.documents) {
        lines.push(`- **${document.title}**${document.excerpt ? ` — ${document.excerpt}` : ''}`);
      }
      if (data.total > data.documents.length) {
        lines.push('', `Showing ${data.documents.length} of ${data.total} documents.`);
      }
      return lines;
    }

    default:
      return [`I could not find data for that question (${today}).`];
  }
}

function answerGeneral({ message, intent = {} }) {
  if (intent.greeting) {
    return withStubNote([
      'Hi! Ask me about an STM feature, your own tasks, notes or documents, or a general topic. I can also propose creating a task, note or document.',
    ]);
  }

  const text = String(message ?? '');
  let lines;

  if (/\breact(?:\.?js)?\b/i.test(text)) {
    lines = [
      '**React** is an open-source JavaScript library for building user interfaces from reusable components.',
      '',
      'It keeps a lightweight description of the UI and updates the page efficiently when data changes. It focuses on the view layer, so routing, data fetching and other concerns are usually added with separate libraries.',
    ];
  } else if (/\bpython\b/i.test(text)) {
    lines = [
      '**Python** is a high-level, general-purpose programming language known for its readable syntax.',
      '',
      'It is widely used for web development, automation, data analysis, machine learning and scripting. Python supports several programming styles, including procedural, object-oriented and functional programming, and has a large standard library plus many third-party packages.',
    ];
  } else if (/\bmachine learning\b/i.test(text)) {
    lines = [
      '**Machine learning** is a branch of artificial intelligence in which computer systems learn patterns from data to make predictions or decisions without being explicitly programmed for every rule.',
      '',
      'Common approaches include supervised learning from labelled examples, unsupervised learning that finds structure in unlabelled data, and reinforcement learning through trial and feedback.',
    ];
  } else if (/\bapi\b/i.test(text)) {
    lines = [
      '**API** stands for Application Programming Interface. It is a defined way for one piece of software to request data or actions from another.',
      '',
      'A web API typically exposes endpoints over HTTP: a client sends a request to a URL with a method such as GET or POST, and the server returns a structured response, often in JSON.',
    ];
  } else if (/\bmongodb\b/i.test(text)) {
    lines = [
      '**MongoDB** is a document-oriented NoSQL database.',
      '',
      'It stores data as flexible, JSON-like BSON documents inside collections, supports indexes and rich queries, and can scale across servers with replication and sharding.',
    ];
  } else if (/\btime management\b/i.test(text)) {
    lines = [
      '**Time management** is the practice of deciding what matters, planning when to do it and protecting your attention from less important work.',
      '',
      'Common habits include setting clear priorities, breaking large goals into small next steps, time-boxing focused work and reviewing what you finished.',
    ];
  } else if (/\b(?:improve|increase|better)\b.*\bproductivity\b|\bproductivity\b.*\b(?:improve|increase|better|tips?)\b/i.test(text)) {
    lines = [
      'To improve productivity, start with a short daily plan and focus on a few important outcomes rather than a long list.',
      '',
      '- Break big tasks into small next steps with a clear deadline.',
      '- Protect focused blocks of time and remove distractions.',
      '- Review what you completed each week and adjust your routine.',
      '- Leave buffer time so unexpected work does not derail the day.',
    ];
  } else {
    lines = [
      'The built-in demo provider does not include reference material for that topic. Connect an OpenAI-compatible provider for open-ended general knowledge answers, or ask me about an STM feature or your workspace.',
    ];
  }

  return withStubNote(lines);
}

function answerAsk({ message, intent = {}, feature, data, today, timezone }) {
  switch (intent.category) {
    case 'feature_question':
      return { answer: withStubNote(featureAnswer(feature).split('\n')) };
    case 'workspace_question':
      return { answer: withStubNote(answerWorkspace(data, { timezone, today })) };
    case 'general_question':
      return { answer: answerGeneral({ message, intent }) };
    case 'writing_request': {
      const summary = intent.action === 'summarize';
      return {
        answer: withStubNote([
          summary
            ? 'Paste the text you want summarized, or pick a note in Write → Summarize.'
            : 'Paste the text you want corrected, or use Write → Grammar to choose a style.',
          '',
          summary
            ? 'For example: "Summarize this paragraph: Artificial Intelligence is a branch of computer science…"'
            : 'For example: "Correct my grammar: i has a apple"',
        ]),
      };
    }
    case 'ambiguous':
      return {
        answer: withStubNote([
          'Could you clarify what you would like help with?',
          '',
          'You can ask about an STM feature (for example, "What is My Day?"), your own tasks, notes or documents, or a general topic. For changes, I can propose creating a task, note or document.',
        ]),
      };
    case 'action_request':
      return {
        answer: withStubNote([
          'I can\'t change existing tasks or workspace items from the Assistant yet. For status, date or deletion changes, open the task in All Tasks or Board.',
          '',
          'I can still propose creating tasks, notes and documents, break down a task, or search your workspace.',
        ]),
      };
    default:
      return { answer: withStubNote(['Ask me about an STM feature, your workspace or a general topic.']) };
  }
}

function answerSearch({ message, matches = [] }) {
  const lines = [STUB_NOTE, ''];
  if (!matches.length) {
    lines.push(`No tasks, notes or documents in your workspace matched "${truncate(message, 100)}". Try a shorter keyword.`);
  } else {
    lines.push(`I found ${matches.length} match${matches.length === 1 ? '' : 'es'} for "${truncate(message, 100)}":`, '');
    for (const match of matches) {
      lines.push(`- **${match.type}**: ${match.title}${match.excerpt ? ` — ${match.excerpt}` : ''}`);
    }
    lines.push('', 'Open the matching item from its page to view or edit it.');
  }
  return { answer: lines.join('\n').slice(0, 8000) };
}

function runOperation(operation, input) {
  switch (operation) {
    case 'ask':
      return answerAsk(input);
    case 'task_extract':
      return { tasks: extractTasks(input.message, input.now, input.timezone) };
    case 'breakdown':
      return { steps: breakdownSteps(input.taskTitle ?? input.message) };
    case 'note':
      return makeNote(input);
    case 'document':
      return makeDocument(input);
    case 'schedule':
      return buildSchedule(input);
    case 'workspace_search':
      return answerSearch(input);
    case 'notes_to_tasks':
      return { tasks: convertNotes(input) };
    default:
      throw new Error(`Unsupported AI operation: ${operation}`);
  }
}

export function createStubProvider() {
  return {
    name: 'stub',
    async complete({ operation, input = {}, messages = [] }) {
      const text = JSON.stringify(runOperation(operation, input));
      const promptText = messages.map((message) => message.content).join('\n') + JSON.stringify(input);
      const promptTokens = Math.max(1, Math.ceil(promptText.length / 4));
      const completionTokens = Math.max(1, Math.ceil(text.length / 4));
      return { text, usage: { promptTokens, completionTokens, totalTokens: promptTokens + completionTokens } };
    },
  };
}
