import { findFeatureInTail } from './features.js';

/** Question openings that can introduce an STM feature, with the tail after the opening. */
const FEATURE_QUESTION_PATTERNS = [
  /^what(?:'s| is) the purpose of\s+(.+)$/i,
  /^what(?:'s| is) the use of\s+(.+)$/i,
  /^what can i do (?:in|with)\s+(.+)$/i,
  /^how (?:does|do)\s+(.+)$/i,
  /^how can i use\s+(.+)$/i,
  /^how is\s+(.+)$/i,
  /^what(?:'s| is| are)\s+(.+)$/i,
  /^(?:explain|describe|tell me about)\s+(.+)$/i,
  /^(?:the\s+)?purpose of\s+(.+)$/i,
];

const CREATE_NOTE_RE =
  /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:create|add|make|write|draft|start)\s+(?:me\s+)?(?:(?:a|an|new|some)\s+)*notes?\b/i;
const CREATE_DOCUMENT_RE =
  /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:create|add|make|write|draft|start)\s+(?:me\s+)?(?:(?:a|an|new|some)\s+)*(?:documents?|docs?)\b/i;
const CREATE_TASK_RE =
  /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:create|add|make|set\s+up|new)\s+(?:me\s+)?(?:(?:a|an|new|some)\s+)*(?:tasks?|to-?dos?)\b/i;
const REMIND_TASK_RE = /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?remind\s+me\s+(?:to|about)\b/i;
const UNSUPPORTED_ACTION_RE =
  /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:mark|complete|finish|move|change|update|edit|rename|delete|remove|archive|restore|unarchive|reopen|close|set)\b/i;

const TASK_NOUN = /\b(?:tasks?|to-?dos?)\b/i;

function writingRequest(action, variant, rawContent) {
  const content = String(rawContent ?? '')
    .trim()
    .replace(/^[.!?]+\s*/, '')
    .trim();
  return {
    category: content ? 'action_request' : 'writing_request',
    action,
    supported: true,
    ...(variant ? { variant } : {}),
    ...(content ? { normalizedMessage: content } : {}),
  };
}

/** Free-text writing requests typed in Ask mode; explicit content is sent straight to the operation. */
function classifyWritingAction(message) {
  const grammar = message.match(
    /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:correct|fix|check|proofread)\s+(?:my\s+|the\s+)?(?:grammar|spelling(?:\s+and\s+grammar)?|english|text|sentence|paragraph)(?:\s+(?:of|in|for))?\s*[:\-]?\s*([\s\S]*)$/i,
  );
  if (grammar) return writingRequest('grammar', null, grammar[1]);

  const summarize = message.match(
    /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:summarize|summarise|sum up)\s+(?:(?:this|the following|the|my)\s+)?(?:paragraph|text|passage|content|writing)\b\s*[:\-]?\s*([\s\S]*)$/i,
  );
  if (summarize) return writingRequest('summarize', null, summarize[1]);

  const summarizeColon = message.match(
    /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:summarize|summarise|sum up)\s*[:\-]\s*([\s\S]+)$/i,
  );
  if (summarizeColon) return writingRequest('summarize', null, summarizeColon[1]);

  const rewrite = message.match(
    /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:make|rewrite|write)\s+(?:this|the following|the|my)\s*(?:message|text|paragraph|sentence|email)?\s+(?:more\s+|in\s+)?(professional|simple\s+english|simple|natural|fluent|clear)(?:\s+english)?\b\s*[:\-]?\s*([\s\S]*)$/i,
  );
  if (rewrite) {
    const raw = rewrite[1].toLowerCase().replace(/\s+/g, ' ');
    const variant = ['simple english', 'simple', 'clear'].includes(raw)
      ? 'simple'
      : raw === 'professional'
        ? 'professional'
        : 'natural';
    return writingRequest('grammar', variant, rewrite[2]);
  }

  return null;
}

function upperFirst(text) {
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

/** Turn "Create a task for tomorrow." into input the task extractor turns into a sensible draft. */
export function normalizeTaskRequest(message) {
  let text = String(message ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[.!?]+$/, '')
    .trim();

  text = text
    .replace(
      /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?remind\s+me\s+(?:to|about)\s+/i,
      '',
    )
    .replace(
      /^(?:please\s+)?(?:(?:can|could|would|will)\s+you\s+)?(?:create|add|make|set\s+up|new)\s+(?:me\s+)?(?:(?:a|an|new|some)\s+)*(?:tasks?|to-?dos?)\b\s*[:\-]?\s*/i,
      '',
    )
    .replace(/^to\s+/i, '')
    .trim();

  if (!text) return 'New task';
  if (/^(?:(?:due|for|by|on|before|in)\b|tomorrow\b|today\b|tonight\b|next\s+week\b|(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b)/i.test(text)) {
    text = `New task ${text}`;
  }
  return upperFirst(text);
}

function cleanSearchTerm(term, nounPattern) {
  return String(term ?? '')
    .replace(new RegExp(`\\b(?:${nounPattern})\\b.*$`, 'i'), '')
    .replace(/^(?:the|my|a|an)\s+/i, '')
    .replace(/^(?:please\s+)/i, '')
    .replace(/[?.!,;:]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
}

function extractSearchTerm(message, nounPattern) {
  const text = String(message ?? '').replace(/\s+/g, ' ').trim();
  const afterPreposition = text.match(/\b(?:about|on|regarding|mentioning|containing|with|for|tagged)\s+(.+)$/i);
  if (afterPreposition) return cleanSearchTerm(afterPreposition[1], nounPattern);

  const beforeNoun = text.match(
    new RegExp(
      `\\b(?:find|show|search|get|look\\s+for|look\\s+up|list|any)\\s+(?:my\\s+|me\\s+|all\\s+|any\\s+|the\\s+)?(.+?)\\s+(?:${nounPattern})\\b`,
      'i',
    ),
  );
  return beforeNoun ? cleanSearchTerm(beforeNoun[1], nounPattern) : '';
}

/** Detect an exhaustive, read-only workspace question and return only the data scope needed. */
export function classifyWorkspaceScope(message) {
  const text = String(message ?? '').toLowerCase();
  const taskMention = TASK_NOUN.test(text);
  const noteMention = /\bnotes?\b/.test(text);
  const documentMention = /\b(?:documents?|docs?)\b/.test(text);
  if (!taskMention && !noteMention && !documentMention) return null;

  if (taskMention) {
    if (/\boverdue\b/.test(text)) return { type: 'overdue_tasks' };
    if (/\btomorrow\b/.test(text)) return { type: 'tasks_due_tomorrow' };
    if (/\btoday\b/.test(text)) return { type: 'tasks_due_today' };
    if (/\b(?:completed|finished|done)\b/.test(text)) return { type: 'completed_tasks' };
    if (/\b(?:how many|count|number of)\b/.test(text)) return { type: 'open_task_count' };
    if (
      /\b(?:open|pending|active|unfinished|in[- ]progress)\b/.test(text) ||
      /\b(?:what|which|show|list|find|do i have)\b/.test(text)
    ) {
      return { type: 'open_tasks' };
    }
  }

  if (
    noteMention &&
    /^(?:please\s+)?(?:summarize|summarise|sum up)\s+(?:all\s+)?(?:my\s+)?(?:latest\s+)?notes?\b/i.test(
      String(message ?? '').trim(),
    )
  ) {
    return { type: 'notes_summary' };
  }

  if (noteMention && /\b(?:find|show|search|list|what|which|any|do i have|look|get)\b/.test(text)) {
    return { type: 'notes_search', query: extractSearchTerm(message, 'notes?') };
  }

  if (
    documentMention &&
    /\b(?:find|show|search|list|what|which|any|do i have|look|get|created)\b/.test(text)
  ) {
    return { type: 'documents_list', query: extractSearchTerm(message, 'documents?|docs?') };
  }

  return null;
}

function classifyAction(message) {
  if (CREATE_NOTE_RE.test(message)) {
    return { category: 'action_request', action: 'note', supported: true };
  }
  if (CREATE_DOCUMENT_RE.test(message)) {
    return { category: 'action_request', action: 'document', supported: true };
  }
  if (CREATE_TASK_RE.test(message) || REMIND_TASK_RE.test(message)) {
    return {
      category: 'action_request',
      action: 'tasks',
      supported: true,
      normalizedMessage: normalizeTaskRequest(message),
    };
  }
  if (UNSUPPORTED_ACTION_RE.test(message)) {
    return { category: 'action_request', supported: false };
  }
  return null;
}

function findFeatureQuestion(message) {
  for (const pattern of FEATURE_QUESTION_PATTERNS) {
    const match = message.match(pattern);
    if (!match) continue;
    const feature = findFeatureInTail(match[1]);
    if (feature) return feature;
  }
  return null;
}

function looksLikeGeneralQuestion(message) {
  return (
    /^(?:what|who|when|where|why|how|which|is|are|can|could|should|do|does|define|explain|describe|tell me about)\b/i.test(
      message,
    ) || message.endsWith('?')
  );
}

/**
 * Deterministic, server-side intent routing. Workspace questions carry only the scope
 * needed to fetch their data; feature and general questions carry no workspace query.
 */
export function classifyIntent(message) {
  const text = String(message ?? '').replace(/\s+/g, ' ').trim();

  const action = classifyAction(text);
  if (action) return action;

  const feature = findFeatureQuestion(text);
  if (feature) return { category: 'feature_question', feature };

  const scope = classifyWorkspaceScope(text);
  if (scope) return { category: 'workspace_question', scope };

  const writing = classifyWritingAction(text);
  if (writing) return writing;

  if (/^(?:hi|hello|hey)\b/i.test(text)) {
    return { category: 'general_question', greeting: true };
  }
  if (looksLikeGeneralQuestion(text)) return { category: 'general_question' };

  return { category: 'ambiguous' };
}
