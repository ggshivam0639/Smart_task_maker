import { useEffect, useState } from 'react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { FileText, Search } from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce.js';
import { countWords, documentExcerpt, documentTitle, stripHtml } from '../../lib/documents.js';
import { cn } from '../../lib/utils.js';
import { EmptyState } from '../common/EmptyState.jsx';
import { Button } from '../ui/button.jsx';
import { Input } from '../ui/input.jsx';
import { Skeleton } from '../ui/skeleton.jsx';

export default function DocumentList({
  documents = [],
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
          placeholder="Search documents"
          aria-label="Search documents"
          className="pl-8"
        />
      </div>

      {isPending && (
        <div className="space-y-2" aria-busy="true">
          {Array.from({ length: 4 }).map((_, index) => (
            <Skeleton key={index} className="h-[96px] w-full rounded-xl" />
          ))}
        </div>
      )}

      {isError && (
        <EmptyState
          icon={FileText}
          title="Could not load documents"
          description={error?.message ?? 'Something went wrong.'}
        >
          <Button variant="outline" onClick={onRetry}>
            Try again
          </Button>
        </EmptyState>
      )}

      {!isPending && !isError && documents.length === 0 && (
        <EmptyState
          icon={FileText}
          title={search ? 'No documents match' : 'No documents here'}
          description={search ? 'Try another word.' : 'Create a document to start writing.'}
        />
      )}

      {!isPending && !isError && documents.length > 0 && (
        <ul className="min-h-0 space-y-2 overflow-y-auto pr-1">
          {documents.map((document) => {
            const active = document._id === selectedId;
            const words = countWords(stripHtml(document.contentHtml));
            return (
              <li key={document._id}>
                <button
                  type="button"
                  onClick={() => onSelect(document)}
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
                      {documentTitle(document)}
                    </span>
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                    {documentExcerpt(document.contentHtml) || 'Empty document'}
                  </p>

                  <div className="mt-2 flex items-center gap-1.5 text-[12px] text-muted-foreground">
                    <span className="tabular-nums">
                      {words} {words === 1 ? 'word' : 'words'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {formatDistanceToNow(parseISO(document.updatedAt), { addSuffix: true })}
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
