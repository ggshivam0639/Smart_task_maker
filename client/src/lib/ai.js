import { ListChecks, MessageCircle, PenLine, Search } from 'lucide-react';
import { api } from './api.js';

/**
 * Modes and actions of the backend-only assistant. `context` marks actions that show a
 * picker (a note, a task, a date or specific notes) so the request can carry its id.
 */
export const AI_MODES = [
  {
    id: 'ask',
    label: 'Ask',
    icon: MessageCircle,
    welcome:
      'Ask about an STM feature, your own tasks, notes or documents, or any general topic. You can also ask me to create a task, note or document.',
    actions: [
      {
        id: 'ask',
        label: 'Ask',
        placeholder: 'Ask about STM, your workspace or a general topic…',
        hint: 'Feature and general answers need no workspace data. Workspace answers use only your own records; new items become proposals you confirm first.',
      },
    ],
  },
  {
    id: 'write',
    label: 'Write',
    icon: PenLine,
    welcome: 'Pick an action above, add your text below and send. Drafts become proposals you save after confirming.',
    actions: [
      {
        id: 'note',
        label: 'Note',
        placeholder: 'e.g. Write a note about the client kickoff',
        hint: 'Drafts a Markdown note you can save to Notes after confirming.',
      },
      {
        id: 'document',
        label: 'Document',
        placeholder: 'e.g. Create a document about onboarding new hires',
        hint: 'Drafts formatted content you can save to Documents after confirming.',
      },
      {
        id: 'grammar',
        label: 'Grammar',
        placeholder: 'Paste text to correct spelling, grammar and punctuation',
        hint: 'Returns the corrected text only, ready to copy. Pick a style to match your audience.',
        variants: [
          { id: 'basic', label: 'Basic Correction' },
          { id: 'professional', label: 'Professional' },
          { id: 'natural', label: 'Natural' },
          { id: 'simple', label: 'Simple English' },
        ],
      },
      {
        id: 'summarize',
        label: 'Summarize',
        placeholder: 'Paste text, or pick one of your notes below',
        hint: 'Summarizes in the style you choose without adding outside facts. Pick a note to summarize its content instead.',
        context: 'note',
        variants: [
          { id: 'short', label: 'Short Summary' },
          { id: 'detailed', label: 'Detailed Summary' },
          { id: 'bullets', label: 'Bullet Summary' },
          { id: 'simple', label: 'Simple Summary' },
          { id: 'academic', label: 'Academic Summary' },
        ],
      },
    ],
  },
  {
    id: 'plan',
    label: 'Plan',
    icon: ListChecks,
    welcome: 'Turn a sentence into tasks, break a task into subtasks or get a suggested schedule for the day.',
    actions: [
      {
        id: 'tasks',
        label: 'Extract tasks',
        placeholder: 'e.g. Pay rent tomorrow; email Sam about launch urgent; water plants',
        hint: 'One task per line, sentence or ;. Understands today, tonight, tomorrow, next week, in N days, weekdays and priority words.',
      },
      {
        id: 'breakdown',
        label: 'Break down',
        placeholder: 'Describe a task, or pick one of your tasks below',
        hint: 'Suggests concrete steps you can add as subtasks or as a new task.',
        context: 'task',
      },
      {
        id: 'schedule',
        label: 'Schedule',
        placeholder: 'Optional: anything to plan around today?',
        hint: 'Plans open tasks 09:00–18:00 with a lunch break, urgent and high priority first.',
        context: 'date',
      },
    ],
  },
  {
    id: 'workspace',
    label: 'Workspace',
    icon: Search,
    welcome: 'Search your tasks, notes and documents, or turn actionable lines in your notes into tasks.',
    actions: [
      {
        id: 'search',
        label: 'Search',
        placeholder: 'Search your tasks, notes and documents…',
        hint: 'Returns up to 5 tasks, notes and documents from your workspace.',
      },
      {
        id: 'notes_to_tasks',
        label: 'Notes → tasks',
        placeholder: 'Optional: add an instruction for the conversion',
        hint: 'Scans checklists and to-do lines. Pick specific notes below or leave empty for your latest 15.',
        context: 'notes',
      },
    ],
  },
];

export function findMode(modeId) {
  return AI_MODES.find((mode) => mode.id === modeId) ?? AI_MODES[0];
}

export function findAction(modeId, actionId) {
  const mode = findMode(modeId);
  return mode.actions.find((action) => action.id === actionId) ?? mode.actions[0];
}

/** Friendly name for a result variant; grammar and summary reuse some ids with different labels. */
export function variantLabel(result) {
  if (!result?.variant) return '';
  const action = result.label === 'Summary' ? 'summarize' : 'grammar';
  const owner = findAction('write', action);
  return owner.variants?.find((variant) => variant.id === result.variant)?.label ?? '';
}

const PROPOSAL_LABELS = {
  create_tasks: { button: 'Add tasks', done: 'Tasks added to your workspace' },
  add_subtasks: { button: 'Add subtasks', done: 'Subtasks added' },
  create_note: { button: 'Save note', done: 'Note saved' },
  create_document: { button: 'Save document', done: 'Document saved' },
};

export function proposalActionLabel(type) {
  return PROPOSAL_LABELS[type]?.button ?? 'Apply';
}

export function proposalDoneMessage(type) {
  return PROPOSAL_LABELS[type]?.done ?? 'Applied';
}

export function proposalConfirmTitle(proposal) {
  const { type, data } = proposal;
  if (type === 'create_tasks') {
    const count = data.tasks.length;
    return `Add ${count} task${count === 1 ? '' : 's'} to your workspace?`;
  }
  if (type === 'add_subtasks') {
    const count = data.subtasks.length;
    return `Add ${count} subtask${count === 1 ? '' : 's'} to this task?`;
  }
  if (type === 'create_note') return 'Save this note?';
  if (type === 'create_document') return 'Save this document?';
  return 'Apply this change?';
}

export function proposalConfirmDescription(proposal) {
  const { type } = proposal;
  if (type === 'create_tasks') return 'The tasks will be created in your workspace. You can edit or delete them afterwards.';
  if (type === 'add_subtasks') return 'The subtasks will be added to the selected task. You can rename or remove them afterwards.';
  if (type === 'create_note') return 'The note will be saved to Notes. You can edit or delete it afterwards.';
  if (type === 'create_document') return 'The document will be saved to Documents. You can edit or delete it afterwards.';
  return 'This will change data in your workspace.';
}

function taskPayload(task) {
  return {
    title: task.title,
    description: task.description ?? '',
    priority: task.priority,
    dueDate: task.dueDate ?? null,
    ...(task.subtasks?.length ? { subtasks: task.subtasks.map(({ title }) => ({ title })) } : {}),
  };
}

/**
 * Applies a confirmed proposal through the ordinary CRUD endpoints, so the normal
 * validation and ownership checks run. Nothing here talks to the AI service.
 */
export async function applyProposal(proposal) {
  const { type, data } = proposal;
  switch (type) {
    case 'create_tasks':
      for (const task of data.tasks) {
        await api.post('/tasks', taskPayload(task));
      }
      return;
    case 'add_subtasks':
      for (const title of data.subtasks) {
        await api.post(`/tasks/${data.taskId}/subtasks`, { title });
      }
      return;
    case 'create_note':
      await api.post('/notes', { title: data.title, content: data.content });
      return;
    case 'create_document':
      await api.post('/documents', { title: data.title, contentHtml: data.contentHtml });
      return;
    default:
      throw new Error('Unknown proposal type');
  }
}
