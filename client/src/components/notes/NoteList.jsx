import { useEffect, useState } from 'react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { FileText, Pin, Search } from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce.js';
import { noteExcerpt, noteTitle } from '../../lib/notes.js';
import { cn } from '../../lib/utils.js';
import { EmptyState } from '../common/EmptyState.jsx';
import { Button } from '../ui/button.jsx';
import { Input } from '../ui/input.jsx';
import { Skeleton } from '../ui/skeleton.jsx';

export default function NoteList({
  notes = [],
  isPending,
  isError,
  error,
  onRetry,
  selectedId,
  onSelect,
  search,
  onSearchChange,
}) {
  const [term, setTerm] = useState(search);
  const debounced = useDebounce(term, 300);

  // Follow the filter box when another control clears the search.
  useEffect(() => {
    setTerm(search);
  }, [search]);

  useEffect(() => {
    if (debounced !== search) onSearchChange(debounced);
  }, [debounced, search, onSearchChange]);

  return (
    <div className="flex min-h-0 flex-col">
      <div className="relative mb-3">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          placeholder="Search notes"
          aria-label="Search notes"
          className="pl-8"
        />
      </div>

      {isPending && (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[92px] w-full rounded-xl" />
          ))}
        </div>
      )}

      {isError && (
        <EmptyState
          icon={FileText}
          title="Could not load notes"
          description={error?.message ?? 'Something went wrong.'}
        >
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </EmptyState>
      )}

      {!isPending && !isError && notes.length === 0 && (
        <EmptyState
          icon={FileText}
          title={search ? 'No notes match' : 'No notes here'}
          description={search ? 'Try another word.' : 'Create a note to start writing.'}
        />
      )}

      {!isPending && !isError && notes.length > 0 && (
        <ul className="min-h-0 space-y-2 overflow-y-auto pr-1">
          {notes.map((note) => {
            const active = note._id === selectedId;
            return (
              <li key={note._id}>
                <button
                  type="button"
                  onClick={() => onSelect(note)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'w-full rounded-xl border p-3.5 text-left shadow-[var(--shadow-card)] transition-[border-color,background-color,box-shadow] duration-150',
                    active
                      ? 'border-primary/35 bg-primary/[0.05] ring-1 ring-primary/10'
                      : 'border-border/80 bg-card hover:border-primary/20 hover:bg-muted/30',
                  )}
                >
                  <div className="flex items-start gap-2">
                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium">
                      {noteTitle(note)}
                    </span>
                    {note.pinned && (
                      <Pin className="mt-0.5 size-3.5 shrink-0 text-primary" aria-label="Pinned" />
                    )}
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {noteExcerpt(note.content) || 'Empty note'}
                  </p>

                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    {note.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-muted px-2 py-0.5 text-[12px] font-medium text-muted-foreground"
                      >
                        #{tag}
                      </span>
                    ))}
                    <span className="ml-auto text-[12px] text-muted-foreground">
                      {formatDistanceToNow(parseISO(note.updatedAt), { addSuffix: true })}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
