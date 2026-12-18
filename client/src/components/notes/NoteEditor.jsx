import { useState } from 'react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Eye,
  Pencil,
  Pin,
  PinOff,
  Trash2,
} from 'lucide-react';
import { useAutosave } from '../../hooks/useAutosave.js';
import { useNoteActions } from '../../hooks/useNotes.js';
import { noteTitle, parseTags } from '../../lib/notes.js';
import { cn } from '../../lib/utils.js';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import { Button } from '../ui/button.jsx';
import { Input } from '../ui/input.jsx';
import { Select } from '../ui/select.jsx';
import Markdown from './Markdown.jsx';

const STATUS_TEXT = {
  idle: '',
  pending: 'Unsaved changes',
  saving: 'Saving…',
  saved: 'Saved',
  error: 'Could not save',
};

function baseline(note) {
  return {
    title: note.title,
    content: note.content,
    tags: note.tags ?? [],
    folderId: note.folderId ?? null,
  };
}

function AutosavePill({ status }) {
  if (!STATUS_TEXT[status]) return null;
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-medium',
        status === 'error'
          ? 'border-destructive/25 bg-destructive/10 text-destructive'
          : 'border-border/70 bg-card text-muted-foreground',
      )}
    >
      <span
        className={cn(
          'size-1.5 rounded-full',
          status === 'error'
            ? 'bg-destructive'
            : status === 'saved'
              ? 'bg-emerald-500'
              : 'animate-pulse bg-amber-500',
        )}
        aria-hidden="true"
      />
      {STATUS_TEXT[status]}
    </span>
  );
}

export default function NoteEditor({ note, folders = [], onBack, onClose }) {
  const { update, remove, setArchived } = useNoteActions();
  const [draft, setDraft] = useState(() => ({
    title: note.title,
    content: note.content,
    tags: (note.tags ?? []).join(', '),
    folderId: note.folderId ?? '',
  }));
  // The editor keeps its own server baseline, so a note that drops out of the
  // current filter cannot cause a save loop against a stale list entry.
  const [saved, setSaved] = useState(() => baseline(note));
  const [mode, setMode] = useState('write');
  const [confirmOpen, setConfirmOpen] = useState(false);

  const value = {
    title: draft.title.trim(),
    content: draft.content,
    tags: parseTags(draft.tags),
    folderId: draft.folderId || null,
  };

  const status = useAutosave({
    value,
    savedValue: saved,
    onSave: async (next) => {
      const { note: updated } = await update.mutateAsync({ id: note._id, ...next });
      setSaved(baseline(updated));
    },
  });

  const set = (patch) => setDraft((current) => ({ ...current, ...patch }));
  const words = draft.content.trim() ? draft.content.trim().split(/\s+/).length : 0;

  return (
    <div className="flex min-h-0 flex-col">
      <div className="mb-4 flex min-h-8 items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="size-8 lg:hidden"
          onClick={onBack}
          aria-label="Back to notes"
        >
          <ArrowLeft />
        </Button>

        <AutosavePill status={status} />

        <div className="ml-auto flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-foreground"
            onClick={() => update.mutate({ id: note._id, pinned: !note.pinned })}
            aria-label={note.pinned ? 'Unpin note' : 'Pin note'}
            title={note.pinned ? 'Unpin note' : 'Pin note'}
          >
            {note.pinned ? <PinOff /> : <Pin />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-foreground"
            onClick={() => {
              setArchived.mutate({ id: note._id, archived: !note.archivedAt });
              onClose();
            }}
            aria-label={note.archivedAt ? 'Restore note' : 'Archive note'}
            title={note.archivedAt ? 'Restore note' : 'Archive note'}
          >
            {note.archivedAt ? <ArchiveRestore /> : <Archive />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConfirmOpen(true)}
            aria-label="Delete note"
            title="Delete note"
          >
            <Trash2 />
          </Button>
        </div>
      </div>

      <Input
        value={draft.title}
        onChange={(event) => set({ title: event.target.value })}
        placeholder="Untitled note"
        aria-label="Note title"
        maxLength={200}
        className="mb-3 h-auto rounded-none border-0 bg-transparent px-0 py-1 font-display text-[1.75rem] font-bold leading-tight tracking-[-0.03em] shadow-none focus-visible:ring-0"
      />

      <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,180px)_minmax(0,1fr)]">
        <Select
          aria-label="Folder"
          value={draft.folderId}
          onChange={(event) => set({ folderId: event.target.value })}
          className="h-8 text-xs"
        >
          <option value="">Unfiled</option>
          {folders.map((folder) => (
            <option key={folder._id} value={folder._id}>
              {folder.name}
            </option>
          ))}
        </Select>

        <Input
          value={draft.tags}
          onChange={(event) => set({ tags: event.target.value })}
          placeholder="Tags, separated by commas"
          aria-label="Tags"
          className="h-8 text-xs"
        />
      </div>

      <div className="mb-2.5 flex flex-wrap items-center gap-2">
        <div
          className="flex items-center gap-0.5 rounded-lg border border-border/70 bg-muted/50 p-0.5 text-xs"
          role="group"
          aria-label="Editor mode"
        >
          <button
            type="button"
            aria-pressed={mode === 'write'}
            onClick={() => setMode('write')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 transition-colors duration-150',
              mode === 'write'
                ? 'bg-card font-medium text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Pencil className="size-3.5" aria-hidden="true" />
            Write
          </button>
          <button
            type="button"
            aria-pressed={mode === 'preview'}
            onClick={() => setMode('preview')}
            className={cn(
              'flex items-center gap-1.5 rounded-md px-2.5 py-1.5 transition-colors duration-150',
              mode === 'preview'
                ? 'bg-card font-medium text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Eye className="size-3.5" aria-hidden="true" />
            Preview
          </button>
        </div>
        <span className="text-[12px] tabular-nums text-muted-foreground">
          {words} {words === 1 ? 'word' : 'words'}
        </span>
        <span className="ml-auto hidden text-[12px] text-muted-foreground sm:inline">
          Autosaves as you type
        </span>
      </div>

      {mode === 'write' ? (
        <textarea
          value={draft.content}
          onChange={(event) => set({ content: event.target.value })}
          aria-label="Note content"
          placeholder="Start writing. Markdown works: # heading, **bold**, - list"
          className="min-h-[50vh] w-full flex-1 resize-y rounded-xl border border-border/80 bg-card p-4 font-mono text-[13px] leading-7 text-foreground shadow-[var(--shadow-card)] placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-ring/20"
        />
      ) : (
        <div className="min-h-[50vh] flex-1 rounded-xl border border-border/80 bg-card p-5 shadow-[var(--shadow-card)]">
          <Markdown content={draft.content} />
        </div>
      )}

      <p className="mt-3 text-[12px] text-muted-foreground">
        Edited {formatDistanceToNow(parseISO(note.updatedAt), { addSuffix: true })}
      </p>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete note?"
        description={`"${noteTitle(note)}" will be removed permanently. This cannot be undone.`}
        onConfirm={() => remove.mutate(note._id, { onSuccess: onClose })}
      />
    </div>
  );
}
