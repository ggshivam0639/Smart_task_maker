import { useState } from 'react';
import { Archive, Folder, Inbox, Notebook, Plus, Trash2, X } from 'lucide-react';
import { cn } from '../../lib/utils.js';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import { Button } from '../ui/button.jsx';
import { Input } from '../ui/input.jsx';
import { Skeleton } from '../ui/skeleton.jsx';

function Item({ active, icon: Icon, label, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors duration-150',
        active
          ? 'bg-primary/[0.09] font-medium text-primary'
          : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
      )}
    >
      <Icon className="size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
      <span className="truncate">{label}</span>
    </button>
  );
}

/** Folder filters shared by notes and documents; `tags` is only rendered when provided. */
export default function FolderSidebar({
  filters,
  onFilterChange,
  folders = [],
  foldersPending,
  tags = [],
  allLabel = 'All items',
  itemNounPlural = 'items',
  onCreateFolder,
  createPending,
  onDeleteFolder,
  deletePending,
}) {
  const [name, setName] = useState('');
  const [deleting, setDeleting] = useState(null);

  const submitFolder = async (event) => {
    event.preventDefault();
    const value = name.trim();
    if (!value) return;
    try {
      await onCreateFolder(value);
      setName('');
    } catch {
      // The toast explains the failure; the typed name stays in the box.
    }
  };

  const hasFilters = Boolean(filters.q || filters.folderId || filters.tag || filters.archived);

  return (
    <div className="space-y-5">
      <nav className="space-y-0.5" aria-label="Library">
        <Item
          active={!filters.folderId}
          icon={Notebook}
          label={allLabel}
          onClick={() => onFilterChange({ folderId: '' })}
        />
        <Item
          active={filters.folderId === 'none'}
          icon={Inbox}
          label="Unfiled"
          onClick={() => onFilterChange({ folderId: 'none' })}
        />
      </nav>

      <div>
        <p className="mb-1.5 px-2.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
          Folders
        </p>

        {foldersPending ? (
          <div className="space-y-1.5 px-2">
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-3/4" />
          </div>
        ) : (
          <div className="space-y-0.5">
            {folders.map((folder) => (
              <div
                key={folder._id}
                className={cn(
                  'group flex items-center rounded-lg',
                  filters.folderId === folder._id && 'bg-primary/[0.09]',
                )}
              >
                <button
                  type="button"
                  onClick={() => onFilterChange({ folderId: folder._id })}
                  className={cn(
                    'flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[13px] transition-colors duration-150',
                    filters.folderId === folder._id
                      ? 'font-medium text-primary'
                      : 'text-muted-foreground hover:bg-muted/70 hover:text-foreground',
                  )}
                >
                  <Folder className="size-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                  <span className="truncate">{folder.name}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Delete folder ${folder.name}`}
                  onClick={() => setDeleting(folder)}
                  className="mr-1 flex size-7 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-100 transition-[opacity,color,background-color] hover:bg-destructive/10 hover:text-destructive focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
            {folders.length === 0 && (
              <p className="px-2.5 py-1 text-xs text-muted-foreground">No folders yet.</p>
            )}
          </div>
        )}

        <form onSubmit={submitFolder} className="mt-2 flex gap-1.5 px-0.5">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="New folder"
            aria-label="New folder name"
            maxLength={60}
            className="h-8 text-xs"
          />
          <Button
            type="submit"
            size="icon"
            className="size-8 shrink-0"
            aria-label="Create folder"
            disabled={!name.trim() || createPending}
          >
            <Plus className="size-3.5" />
          </Button>
        </form>
      </div>

      {tags.length > 0 && (
        <div>
          <p className="mb-1.5 px-2.5 text-[12px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/80">
            Tags
          </p>
          <div className="flex flex-wrap gap-1.5 px-1.5">
            {tags.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => onFilterChange({ tag: filters.tag === tag ? '' : tag })}
                className={cn(
                  'rounded-full border px-2 py-0.5 text-[12px] transition-colors',
                  filters.tag === tag
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border/70 bg-background/50 text-muted-foreground hover:border-input hover:text-foreground',
                )}
              >
                #{tag}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="space-y-1 border-t border-border/60 pt-3">
        <label className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground">
          <input
            type="checkbox"
            checked={filters.archived}
            onChange={(event) => onFilterChange({ archived: event.target.checked })}
            className="size-4 accent-primary"
          />
          <Archive className="size-4" strokeWidth={1.8} aria-hidden="true" />
          Show archived
        </label>

        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-muted-foreground"
            onClick={() => onFilterChange({ q: '', folderId: '', tag: '', archived: false })}
          >
            <X />
            Clear filters
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title="Delete folder?"
        description={`"${deleting?.name}" will be removed. Its ${itemNounPlural} are kept and moved to Unfiled.`}
        confirmLabel="Delete folder"
        pending={deletePending}
        onConfirm={() => {
          if (!deleting) return;
          onDeleteFolder(deleting._id);
          if (filters.folderId === deleting._id) onFilterChange({ folderId: '' });
        }}
      />
    </div>
  );
}
