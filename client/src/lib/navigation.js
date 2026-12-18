import {
  Archive,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  Columns3,
  FileText,
  LayoutDashboard,
  ListTodo,
  NotebookPen,
  Sparkles,
  Sun,
  Timer,
} from 'lucide-react';

export const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true, section: 'workspace' },
  { to: '/my-day', label: 'My Day', icon: Sun, section: 'workspace' },
  { to: '/assistant', label: 'Assistant', icon: Sparkles, section: 'workspace' },
  { to: '/tasks', label: 'All Tasks', icon: ListTodo, section: 'workspace' },
  { to: '/notes', label: 'Notes', icon: NotebookPen, section: 'workspace' },
  { to: '/documents', label: 'Documents', icon: FileText, section: 'workspace' },
  { to: '/board', label: 'Board', icon: Columns3, section: 'workspace' },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, section: 'workspace' },
  { to: '/productivity', label: 'Productivity', icon: Timer, section: 'workspace' },
  { to: '/upcoming', label: 'Upcoming', icon: CalendarClock, section: 'review' },
  { to: '/completed', label: 'Completed', icon: CheckCircle2, section: 'review' },
  { to: '/archived', label: 'Archived', icon: Archive, section: 'review' },
];

export const NAV_SECTIONS = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'review', label: 'Review' },
];
