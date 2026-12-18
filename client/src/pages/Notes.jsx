import { useCallback, useState } from 'react';
import { FileText, Plus } from 'lucide-react';
import NoteEditor from '../components/notes/NoteEditor.jsx';
import NoteList from '../components/notes/NoteList.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import FolderSidebar from '../components/common/FolderSidebar.jsx';
import { PageHeader } from '../components/common/PageHeader.jsx';
import { Button } from '../components/ui/button.jsx';
import { useFolderActions, useFolders, useNoteActions, useNotes, useNoteTags } from '../hooks/useNotes.js';
import { cn } from '../lib/utils.js';

const PANEL =
  'rounded-xl border border-border/70 bg-card/55 p-3 shadow-[var(--shadow-card)] lg:sticky lg:top-20';

export default function Notes() {
  const [filters, setFilters] = useState({ q: '', folderId: '', tag: '', archived: false });
  const [selected, setSelected] = useState(null);

  const notesQuery = useNotes(filters);
  const foldersQuery = useFolders();
  const tagsQuery = useNoteTags();
  const { create } = useNoteActions();
  const folderActions = useFolderActions();

  const onFilterChange = useCallback((patch) => {
    setFilters((current) => ({ ...current, ...patch }));
  }, []);

  const notes = notesQuery.data ?? [];
  // Fall back to the snapshot so a freshly created note is visible even when the
  // active filter does not include it yet.
  const liveNote = selected
    ? (notes.find((note) => note._id === selected._id) ?? selected)
    : null;

  const newNote = async () => {
    const { note } = await create.mutateAsync({
      title: '',
      content: '',
      folderId: filters.folderId && filters.folderId !== 'none' ? filters.folderId : null,
    });
    setSelected(note);
  };

  return (
    <>
      <PageHeader
        title="Notes"
        description="Think in markdown. Everything saves as you type."
        actions={
          <Button onClick={newNote} disabled={create.isPending}>
            <Plus />
            New note
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[204px_minmax(0,306px)_minmax(0,1fr)] lg:items-start">
        <aside className={cn(PANEL, 'min-w-0', selected && 'hidden lg:block')}>
          <FolderSidebar
            filters={filters}
            onFilterChange={onFilterChange}
            folders={foldersQuery.data ?? []}
            foldersPending={foldersQuery.isPending}
            tags={tagsQuery.data ?? []}
            allLabel="All notes"
            itemNounPlural="notes"
            onCreateFolder={folderActions.create.mutateAsync}
            createPending={folderActions.create.isPending}
            onDeleteFolder={folderActions.remove.mutate}
            deletePending={folderActions.remove.isPending}
          />
        </aside>

        <section
          className={cn(
            PANEL,
            'flex min-h-0 flex-col lg:max-h-[calc(100vh-6.75rem)]',
            selected && 'hidden lg:flex',
          )}
        >
          <NoteList
            notes={notes}
            isPending={notesQuery.isPending}
            isError={notesQuery.isError}
            error={notesQuery.error}
            onRetry={notesQuery.refetch}
            selectedId={selected?._id}
            onSelect={setSelected}
            search={filters.q}
            onSearchChange={(q) => onFilterChange({ q })}
          />
        </section>

        <section className={cn('min-w-0', !selected && 'hidden lg:block')}>
          {liveNote ? (
            <NoteEditor
              key={liveNote._id}
              note={liveNote}
              folders={foldersQuery.data ?? []}
              onBack={() => setSelected(null)}
              onClose={() => setSelected(null)}
            />
          ) : (
            <EmptyState
              icon={FileText}
              title="Select a note"
              description="Pick a note on the left, or create a new one."
              className="rounded-xl border border-dashed border-border/80 bg-card/40 py-20"
            />
          )}
        </section>
      </div>
    </>
  );
}
