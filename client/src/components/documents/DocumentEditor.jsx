import { useState } from 'react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  Bold,
  Code,
  FileDown,
  Heading1,
  Heading2,
  Heading3,
  Italic,
  List,
  ListOrdered,
  Minus,
  Printer,
  Quote,
  Redo2,
  Strikethrough,
  Trash2,
  Underline,
  Undo2,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAutosave } from '../../hooks/useAutosave.js';
import { useDocumentActions } from '../../hooks/useDocuments.js';
import { countWords, documentTitle, stripHtml } from '../../lib/documents.js';
import { downloadMarkdown, printPdf } from '../../lib/export.js';
import { cn } from '../../lib/utils.js';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import { Button } from '../ui/button.jsx';
import { Input } from '../ui/input.jsx';
import { Select } from '../ui/select.jsx';

const STATUS_TEXT = {
  idle: '',
  pending: 'Unsaved changes',
  saving: 'Saving…',
  saved: 'Saved',
  error: 'Could not save',
};

// TipTap reports an empty document as an empty paragraph; treat both as "no content"
// so opening a blank document does not immediately trigger an autosave.
function normalizeHtml(html) {
  return !html || html === '<p></p>' ? '' : html;
}

function baseline(document) {
  return {
    title: document.title,
    contentHtml: normalizeHtml(document.contentHtml),
    folderId: document.folderId ?? null,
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

function ToolButton({ label, active, disabled, onClick, children }) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      title={label}
      disabled={disabled}
      // Keep the editor selection when clicking a toolbar button.
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
      className={cn(
        'flex size-8 items-center justify-center rounded-lg text-muted-foreground transition-colors duration-150 hover:bg-card hover:text-foreground disabled:pointer-events-none disabled:opacity-35',
        active && 'bg-card text-primary shadow-sm ring-1 ring-border/70',
      )}
    >
      {children}
    </button>
  );
}

function Toolbar({ editor, state }) {
  if (!editor || !state) return null;

  const tools = [
    {
      label: 'Bold',
      active: state.bold,
      icon: Bold,
      run: () => editor.chain().focus().toggleBold().run(),
    },
    {
      label: 'Italic',
      active: state.italic,
      icon: Italic,
      run: () => editor.chain().focus().toggleItalic().run(),
    },
    {
      label: 'Underline',
      active: state.underline,
      icon: Underline,
      run: () => editor.chain().focus().toggleUnderline().run(),
    },
    {
      label: 'Strikethrough',
      active: state.strike,
      icon: Strikethrough,
      run: () => editor.chain().focus().toggleStrike().run(),
    },
    {
      label: 'Heading 1',
      active: state.h1,
      icon: Heading1,
      run: () => editor.chain().focus().toggleHeading({ level: 1 }).run(),
    },
    {
      label: 'Heading 2',
      active: state.h2,
      icon: Heading2,
      run: () => editor.chain().focus().toggleHeading({ level: 2 }).run(),
    },
    {
      label: 'Heading 3',
      active: state.h3,
      icon: Heading3,
      run: () => editor.chain().focus().toggleHeading({ level: 3 }).run(),
    },
    {
      label: 'Bullet list',
      active: state.bulletList,
      icon: List,
      run: () => editor.chain().focus().toggleBulletList().run(),
    },
    {
      label: 'Numbered list',
      active: state.orderedList,
      icon: ListOrdered,
      run: () => editor.chain().focus().toggleOrderedList().run(),
    },
    {
      label: 'Quote',
      active: state.blockquote,
      icon: Quote,
      run: () => editor.chain().focus().toggleBlockquote().run(),
    },
    {
      label: 'Code block',
      active: state.codeBlock,
      icon: Code,
      run: () => editor.chain().focus().toggleCodeBlock().run(),
    },
    {
      label: 'Divider',
      icon: Minus,
      run: () => editor.chain().focus().setHorizontalRule().run(),
    },
  ];

  return (
    <div
      role="toolbar"
      aria-label="Formatting"
      className="mb-3 flex flex-wrap items-center gap-0.5 rounded-xl border border-border/70 bg-muted/40 p-1 shadow-[var(--shadow-card)]"
    >
      {tools.map((tool, index) => (
        <span key={tool.label} className="flex items-center">
          {index === 4 && <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />}
          {index === 8 && <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />}
          {index === 10 && <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />}
          <ToolButton label={tool.label} active={tool.active} onClick={tool.run}>
            <tool.icon className="size-4" aria-hidden="true" />
          </ToolButton>
        </span>
      ))}
      <span className="ml-auto flex items-center gap-0.5">
        <ToolButton
          label="Undo"
          disabled={!state.canUndo}
          onClick={() => editor.chain().focus().undo().run()}
        >
          <Undo2 className="size-4" aria-hidden="true" />
        </ToolButton>
        <ToolButton
          label="Redo"
          disabled={!state.canRedo}
          onClick={() => editor.chain().focus().redo().run()}
        >
          <Redo2 className="size-4" aria-hidden="true" />
        </ToolButton>
      </span>
    </div>
  );
}

export default function DocumentEditor({ document, folders = [], onBack, onClose }) {
  const { update, remove, setArchived } = useDocumentActions();
  const [draft, setDraft] = useState(() => ({
    title: document.title,
    folderId: document.folderId ?? '',
    html: normalizeHtml(document.contentHtml),
  }));
  // The editor keeps its own server baseline, so a document that drops out of the
  // current filter cannot cause a save loop against a stale list entry.
  const [saved, setSaved] = useState(() => baseline(document));
  const [confirmOpen, setConfirmOpen] = useState(false);

  const editor = useEditor({
    extensions: [StarterKit.configure({ link: { openOnClick: false } })],
    content: document.contentHtml || '',
    immediatelyRender: false,
    // Toolbar active states and undo/redo availability read from each transaction.
    // (useEditorState stays empty after `immediatelyRender: false` until a transaction fires.)
    shouldRerenderOnTransaction: true,
    editorProps: {
      attributes: {
        class: 'document-editor min-h-[50vh] px-5 py-4 text-[15px] leading-7 focus:outline-none',
        role: 'textbox',
        'aria-multiline': 'true',
        'aria-label': 'Document content',
      },
    },
    onUpdate: ({ editor: current }) => {
      setDraft((existing) => ({ ...existing, html: normalizeHtml(current.getHTML()) }));
    },
  });

  const editorState = editor
    ? {
        bold: editor.isActive('bold'),
        italic: editor.isActive('italic'),
        underline: editor.isActive('underline'),
        strike: editor.isActive('strike'),
        h1: editor.isActive('heading', { level: 1 }),
        h2: editor.isActive('heading', { level: 2 }),
        h3: editor.isActive('heading', { level: 3 }),
        bulletList: editor.isActive('bulletList'),
        orderedList: editor.isActive('orderedList'),
        blockquote: editor.isActive('blockquote'),
        codeBlock: editor.isActive('codeBlock'),
        canUndo: editor.can().undo(),
        canRedo: editor.can().redo(),
      }
    : null;

  const value = {
    title: draft.title.trim(),
    contentHtml: draft.html,
    folderId: draft.folderId || null,
  };

  const status = useAutosave({
    value,
    savedValue: saved,
    onSave: async (next) => {
      const { document: updated } = await update.mutateAsync({ id: document._id, ...next });
      setSaved(baseline(updated));
    },
  });

  const set = (patch) => setDraft((current) => ({ ...current, ...patch }));
  const words = countWords(stripHtml(draft.html));

  const exportMarkdown = () => {
    downloadMarkdown({ title: draft.title, contentHtml: draft.html });
    toast.success('Markdown downloaded');
  };

  const exportPdf = () => {
    const opened = printPdf({ title: draft.title, contentHtml: draft.html });
    if (!opened) toast.error('Allow pop-ups to export as PDF');
  };

  return (
    <div className="flex min-h-0 flex-col">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          className="size-8 lg:hidden"
          onClick={onBack}
          aria-label="Back to documents"
        >
          <ArrowLeft />
        </Button>

        <AutosavePill status={status} />

        <div className="ml-auto flex items-center gap-0.5">
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={exportMarkdown}
            aria-label="Export as Markdown"
            title="Export as Markdown"
          >
            <FileDown />
            <span className="hidden xl:inline">Markdown</span>
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={exportPdf}
            aria-label="Export as PDF"
            title="Export as PDF"
          >
            <Printer />
            <span className="hidden xl:inline">PDF</span>
          </Button>
          <span className="mx-1 h-4 w-px bg-border" aria-hidden="true" />
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-foreground"
            onClick={() => {
              setArchived.mutate({ id: document._id, archived: !document.archivedAt });
              onClose();
            }}
            aria-label={document.archivedAt ? 'Restore document' : 'Archive document'}
            title={document.archivedAt ? 'Restore document' : 'Archive document'}
          >
            {document.archivedAt ? <ArchiveRestore /> : <Archive />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            onClick={() => setConfirmOpen(true)}
            aria-label="Delete document"
            title="Delete document"
          >
            <Trash2 />
          </Button>
        </div>
      </div>

      <Input
        value={draft.title}
        onChange={(event) => set({ title: event.target.value })}
        placeholder="Untitled document"
        aria-label="Document title"
        maxLength={200}
        className="mb-3 h-auto rounded-none border-0 bg-transparent px-0 py-1 font-display text-[1.75rem] font-bold leading-tight tracking-[-0.03em] shadow-none focus-visible:ring-0"
      />

      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-2">
        <Select
          aria-label="Folder"
          value={draft.folderId}
          onChange={(event) => set({ folderId: event.target.value })}
          className="h-8 w-auto min-w-36 text-xs"
        >
          <option value="">Unfiled</option>
          {folders.map((folder) => (
            <option key={folder._id} value={folder._id}>
              {folder.name}
            </option>
          ))}
        </Select>

        <span className="text-xs tabular-nums text-muted-foreground">
          {words} {words === 1 ? 'word' : 'words'}
        </span>
        <span className="ml-auto text-[12px] text-muted-foreground">
          Autosaves as you type
        </span>
      </div>

      <Toolbar editor={editor} state={editorState} />

      <div className="min-h-[50vh] flex-1 rounded-xl border border-border/80 bg-card shadow-[var(--shadow-card)] transition-[border-color,box-shadow] duration-150 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/15">
        <EditorContent editor={editor} />
      </div>

      <p className="mt-3 text-[12px] text-muted-foreground">
        {documentTitle(document)} · edited{' '}
        {formatDistanceToNow(parseISO(document.updatedAt), { addSuffix: true })}
      </p>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Delete document?"
        description={`"${documentTitle(document)}" will be removed permanently. This cannot be undone.`}
        onConfirm={() => remove.mutate(document._id, { onSuccess: onClose })}
      />
    </div>
  );
}
