import { useCallback, useState } from 'react';
import { ArrowUpRight, FileText, Plus } from 'lucide-react';
import DocumentEditor from '../components/documents/DocumentEditor.jsx';
import DocumentList from '../components/documents/DocumentList.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import FolderSidebar from '../components/common/FolderSidebar.jsx';
import { PageHeader } from '../components/common/PageHeader.jsx';
import { Button } from '../components/ui/button.jsx';
import { useDocumentActions, useDocuments } from '../hooks/useDocuments.js';
import { useFolderActions, useFolders } from '../hooks/useNotes.js';
import { DOCUMENT_TEMPLATES } from '../lib/documents.js';
import { cn } from '../lib/utils.js';

const PANEL =
  'rounded-xl border border-border/70 bg-card/55 p-3 shadow-[var(--shadow-card)] lg:sticky lg:top-20';

export default function Documents() {
  const [filters, setFilters] = useState({ q: '', folderId: '', archived: false });
  const [selected, setSelected] = useState(null);

  const documentsQuery = useDocuments(filters);
  const foldersQuery = useFolders();
  const { create } = useDocumentActions();
  const folderActions = useFolderActions();

  const onFilterChange = useCallback((patch) => {
    setFilters((current) => ({ ...current, ...patch }));
  }, []);

  const documents = documentsQuery.data ?? [];
  // Fall back to the snapshot so a freshly created document is visible even when the
  // active filter does not include it yet.
  const liveDocument = selected
    ? (documents.find((document) => document._id === selected._id) ?? selected)
    : null;

  const newDocument = async (template = { title: '', contentHtml: '' }) => {
    try {
      const { document } = await create.mutateAsync({
        title: template.title ?? '',
        contentHtml: template.contentHtml ?? '',
        folderId: filters.folderId && filters.folderId !== 'none' ? filters.folderId : null,
      });
      setSelected(document);
    } catch {
      // The toast explains the failure.
    }
  };

  return (
    <>
      <PageHeader
        title="Documents"
        description="Write, organize and export. Everything saves as you type."
        actions={
          <Button onClick={() => newDocument()} disabled={create.isPending}>
            <Plus />
            New document
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[204px_minmax(0,300px)_minmax(0,1fr)] lg:items-start">
        <aside className={cn(PANEL, 'min-w-0', selected && 'hidden lg:block')}>
          <FolderSidebar
            filters={filters}
            onFilterChange={onFilterChange}
            folders={foldersQuery.data ?? []}
            foldersPending={foldersQuery.isPending}
            allLabel="All documents"
            itemNounPlural="documents"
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
          <DocumentList
            documents={documents}
            isPending={documentsQuery.isPending}
            isError={documentsQuery.isError}
            error={documentsQuery.error}
            onRetry={documentsQuery.refetch}
            selectedId={selected?._id}
            onSelect={setSelected}
            search={filters.q}
            onSearchChange={(q) => onFilterChange({ q })}
          />
        </section>

        <section className={cn('min-w-0', !selected && 'hidden lg:block')}>
          {liveDocument ? (
            <DocumentEditor
              key={liveDocument._id}
              document={liveDocument}
              folders={foldersQuery.data ?? []}
              onBack={() => setSelected(null)}
              onClose={() => setSelected(null)}
            />
          ) : (
            <div className="rounded-xl border border-dashed border-border/80 bg-card/40 px-4 py-12 sm:px-8">
              <EmptyState
                icon={FileText}
                title="Select a document"
                description="Pick a document on the left, or start from a template."
              >
                <div className="grid w-full max-w-xl gap-2 text-left sm:grid-cols-2">
                  {DOCUMENT_TEMPLATES.map((template) => (
                    <button
                      key={template.id}
                      type="button"
                      disabled={create.isPending}
                      onClick={() => newDocument(template)}
                      className="group rounded-xl border border-border/80 bg-card p-3.5 text-left shadow-[var(--shadow-card)] transition-[border-color,box-shadow] duration-150 hover:border-primary/30 hover:shadow-[var(--shadow-card-hover)] disabled:opacity-60"
                    >
                      <p className="flex items-center justify-between gap-2 text-sm font-medium">
                        {template.name}
                        <ArrowUpRight
                          className="size-3.5 shrink-0 text-muted-foreground transition-colors group-hover:text-primary"
                          aria-hidden="true"
                        />
                      </p>
                      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                        {template.description}
                      </p>
                    </button>
                  ))}
                </div>
              </EmptyState>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
