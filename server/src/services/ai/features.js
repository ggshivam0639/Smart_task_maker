/**
 * Server-owned documentation of the STM features that actually exist. It is kept
 * separate from workspace data so feature questions work on an empty workspace.
 */
export const STM_FEATURES = [
  {
    id: 'smart-task-maker',
    name: 'Smart Task Maker (STM)',
    aliases: ['smart task maker', 'smart task maker (stm)', 'stm'],
    summary:
      'Smart Task Maker (STM) is a personal productivity and task management workspace that brings tasks, planning, notes and documents together in one place.',
    details: [
      'Organize work in All Tasks, focus on today in My Day, move tasks across statuses on the Board, and follow deadlines in Calendar, Upcoming, Completed and Archived.',
      'Write and organize in Notes and Documents, and track focus sessions, habits and weekly progress in Productivity.',
      'Use the Assistant to ask about STM features, your own workspace or general topics, and to propose new tasks, notes and documents that only change data after you confirm.',
      'Manage your name, timezone, built-in avatar and password in Settings. Every account has its own private workspace.',
    ],
  },
  {
    id: 'avatar-gallery',
    name: 'Avatar Gallery',
    aliases: ['avatar gallery', 'avatar', 'profile picture', 'profile avatar', 'profile image'],
    summary:
      'The Avatar Gallery is a built-in set of local illustrated profile pictures you choose in Settings.',
    details: [
      'Open Settings → Profile and choose Change Avatar to pick from the built-in gallery.',
      'Select an avatar to preview it, then Save to update your profile picture or Reset to default to go back to your initials.',
      'Your choice is stored as a gallery id on your own account only, so it persists across refreshes and sign-ins without external links or image uploads.',
    ],
  },
  {
    id: 'settings',
    name: 'Settings',
    aliases: ['settings', 'profile information', 'profile settings', 'profile'],
    summary: 'Settings is where you manage your profile and account security.',
    details: [
      'Update the name shown across the workspace, your IANA timezone (for example Asia/Kolkata), and your avatar.',
      'Change Avatar opens the built-in avatar gallery with preview, Save, Cancel and Reset to default.',
      'Change your password while keeping your current session signed in. Email changes are not supported yet.',
    ],
  },
  {
    id: 'dashboard',
    name: 'Dashboard',
    aliases: ['dashboard', 'home', 'overview'],
    summary: 'The Dashboard is your home overview of your own non-archived tasks.',
    details: [
      'Six counters: pending, in progress, due today, overdue, next 7 days and completed.',
      'A My Day list of tasks due today and a 7-day task completion trend.',
      'Recent activity across your tasks, notes and documents, plus shortcuts to Assistant, Notes, Documents and Calendar.',
    ],
  },
  {
    id: 'my-day',
    name: 'My Day',
    aliases: ['my day', 'my-day'],
    summary: 'My Day focuses on the tasks due today in your local timezone.',
    details: [
      'Shows today\'s tasks with priority and due time.',
      'Lets you complete a task directly from the list.',
      'Leaves archived and other users\' tasks out of the view.',
    ],
  },
  {
    id: 'assistant',
    name: 'Assistant',
    aliases: ['assistant', 'ai assistant', 'ai'],
    summary: 'The Assistant is a private AI workspace helper available in four modes.',
    details: [
      'Ask answers questions about STM features, your own workspace data and general topics, and routes supported action requests such as creating a task, note or document into proposals.',
      'Write drafts notes and documents, corrects grammar and summarizes text or a selected note.',
      'Plan extracts tasks from natural language, breaks a task into subtasks and suggests a daily schedule from open tasks.',
      'Workspace searches your tasks, notes and documents and can turn actionable lines in your notes into task proposals.',
      'Nothing changes in your workspace until you review and confirm a proposal.',
    ],
  },
  {
    id: 'all-tasks',
    name: 'All Tasks',
    aliases: ['all tasks', 'tasks'],
    summary: 'All Tasks is where you create, find and manage every active task in one list.',
    details: [
      'Add tasks with a title, optional description, priority, status, due date and recurrence.',
      'Search and filter by status or priority, and choose how the list is sorted.',
      'Open a task to edit it, manage subtasks, change its status, archive it or delete it.',
    ],
  },
  {
    id: 'notes',
    name: 'Notes',
    aliases: ['notes'],
    summary: 'Notes is a markdown writing space with autosave, folders, tags and search.',
    details: [
      'Write notes in Markdown with a live preview and automatic saving as you type.',
      'Organize notes into folders, add tags, pin important notes and archive old ones.',
      'Search and filter notes by folder or tag; deleting a folder moves its notes to Unfiled instead of deleting them.',
    ],
  },
  {
    id: 'documents',
    name: 'Documents',
    aliases: ['documents', 'document', 'docs'],
    summary: 'Documents is a rich-text workspace for longer writing, with folders and templates.',
    details: [
      'Write with a rich-text toolbar covering headings, lists, quotes, code blocks, bold, italic and more.',
      'Start blank or from a template such as meeting notes, project brief or weekly plan, and autosave as you type.',
      'Organize and search documents by folder, archive them, and export a document as Markdown or through the browser\'s print-to-PDF dialog.',
    ],
  },
  {
    id: 'board',
    name: 'Board',
    aliases: ['board', 'kanban'],
    summary: 'The Board is a Kanban view of your tasks grouped into status columns.',
    details: [
      'Columns are Pending, In Progress and Completed.',
      'Drag a task between columns to change its status, or open a task from the board.',
      'The board uses the same tasks, priorities and ownership rules as the rest of STM.',
    ],
  },
  {
    id: 'calendar',
    name: 'Calendar',
    aliases: ['calendar'],
    summary: 'Calendar shows your task deadlines in Day, Week and Month views.',
    details: [
      'Switch between Day, Week (Monday to Sunday) and Month views.',
      'Click a task to open its details, or create a new task from the toolbar.',
      'A reminders panel lists open tasks due in the next 7 days.',
    ],
  },
  {
    id: 'productivity',
    name: 'Productivity',
    aliases: ['productivity'],
    summary: 'The Productivity section combines a focus timer, a habit tracker and a weekly report built from your own data.',
    details: [
      'Focus timer: choose 15, 25, 45 or 60 minutes, then start, pause, resume or reset it. A finished session is logged.',
      'Habits: create habits and tick off each day in a Monday-to-Sunday week strip.',
      'Weekly report: totals for tasks completed, tasks created, focus time and sessions, and habit check-ins.',
      'Bar charts show tasks completed per day and focus minutes per day for the selected week.',
    ],
  },
  {
    id: 'upcoming',
    name: 'Upcoming',
    aliases: ['upcoming'],
    summary: 'Upcoming lists your tasks that are scheduled ahead.',
    details: [
      'Shows active tasks with a future due date so you can plan ahead.',
      'Open a task from the list to view or edit its details.',
    ],
  },
  {
    id: 'completed',
    name: 'Completed',
    aliases: ['completed'],
    summary: 'Completed collects the tasks you have finished.',
    details: [
      'Shows tasks whose status is Completed.',
      'Open a task to review it or change its status if you need to pick it back up.',
    ],
  },
  {
    id: 'archived',
    name: 'Archived',
    aliases: ['archived', 'archive'],
    summary: 'Archived holds tasks you have put away without deleting them.',
    details: [
      'Archived tasks are excluded from the Dashboard, Calendar and other active views.',
      'You can open an archived task and restore it at any time.',
    ],
  },
];

function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Match a feature from the beginning of a question tail, e.g. "the Board section". */
export function findFeatureInTail(tail) {
  const text = normalize(tail).replace(/^(?:the|a|an)\s+/, '');
  for (const feature of STM_FEATURES) {
    for (const alias of [...feature.aliases].sort((a, b) => b.length - a.length)) {
      const pattern = new RegExp(`^${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (pattern.test(text)) return feature;
    }
  }
  return null;
}

export function featureAnswer(feature) {
  return [
    `**${feature.name}**`,
    '',
    feature.summary,
    '',
    ...feature.details.map((item) => `- ${item}`),
  ].join('\n');
}
