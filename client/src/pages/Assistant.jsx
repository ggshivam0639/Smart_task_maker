import { useEffect, useRef, useState } from 'react';
import { formatDistanceToNow, parseISO } from 'date-fns';
import { AlertCircle, History, Loader2, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import MessageBubble from '../components/ai/MessageBubble.jsx';
import ProviderStatus from '../components/ai/ProviderStatus.jsx';
import ConfirmDialog from '../components/common/ConfirmDialog.jsx';
import { EmptyState } from '../components/common/EmptyState.jsx';
import { PageHeader } from '../components/common/PageHeader.jsx';
import { Button } from '../components/ui/button.jsx';
import { Card } from '../components/ui/card.jsx';
import { Input } from '../components/ui/input.jsx';
import { Select } from '../components/ui/select.jsx';
import { Skeleton } from '../components/ui/skeleton.jsx';
import { Textarea } from '../components/ui/textarea.jsx';
import {
  useAiActions,
  useAiStatus,
  useConversation,
  useConversations,
  usePickerNotes,
  usePickerTasks,
} from '../hooks/useAi.js';
import { AI_MODES, findAction, findMode } from '../lib/ai.js';
import { cn } from '../lib/utils.js';

const EMPTY_CONTEXT = { noteId: '', taskId: '', date: '', noteIds: [] };

function LoadError({ label, onRetry }) {
  return (
    <p className="mt-1 text-[12px] text-destructive">
      Could not load {label}.{' '}
      <button type="button" className="underline" onClick={onRetry}>
        Try again
      </button>
    </p>
  );
}

/** Optional context picker for actions that accept a note, task, date or specific notes. */
function ContextPicker({ action, context, setContext }) {
  const picker = action.context;
  const notesQuery = usePickerNotes(picker === 'note' || picker === 'notes');
  const tasksQuery = usePickerTasks(picker === 'task');

  if (!picker) return null;

  if (picker === 'date') {
    return (
      <div>
        <label htmlFor="ai-context-date" className="mb-1 block text-xs font-medium text-muted-foreground">
          Day to plan (optional)
        </label>
        <Input
          id="ai-context-date"
          type="date"
          value={context.date}
          onChange={(event) => setContext((current) => ({ ...current, date: event.target.value }))}
          className="sm:max-w-52"
        />
        <p className="mt-1 text-[12px] text-muted-foreground">Leave empty to plan for today.</p>
      </div>
    );
  }

  if (picker === 'note') {
    const notes = notesQuery.data ?? [];
    return (
      <div>
        <label htmlFor="ai-context-note" className="mb-1 block text-xs font-medium text-muted-foreground">
          Note to summarize (optional)
        </label>
        <Select
          id="ai-context-note"
          value={context.noteId}
          disabled={notesQuery.isPending}
          onChange={(event) => setContext((current) => ({ ...current, noteId: event.target.value }))}
        >
          <option value="">
            {notesQuery.isPending ? 'Loading notes…' : 'None — summarize the text above'}
          </option>
          {notes.map((note) => (
            <option key={note._id} value={note._id}>
              {note.title || 'Untitled note'}
            </option>
          ))}
        </Select>
        {notesQuery.isError && <LoadError label="notes" onRetry={() => notesQuery.refetch()} />}
      </div>
    );
  }

  if (picker === 'task') {
    const tasks = tasksQuery.data ?? [];
    return (
      <div>
        <label htmlFor="ai-context-task" className="mb-1 block text-xs font-medium text-muted-foreground">
          Task to break down (optional)
        </label>
        <Select
          id="ai-context-task"
          value={context.taskId}
          disabled={tasksQuery.isPending}
          onChange={(event) => setContext((current) => ({ ...current, taskId: event.target.value }))}
        >
          <option value="">
            {tasksQuery.isPending ? 'Loading tasks…' : 'None — break down the description above'}
          </option>
          {tasks.map((task) => (
            <option key={task._id} value={task._id}>
              {task.title}
            </option>
          ))}
        </Select>
        {tasksQuery.isError && <LoadError label="tasks" onRetry={() => tasksQuery.refetch()} />}
      </div>
    );
  }

  // picker === 'notes': optional multi-select, defaults to the latest notes on the server.
  const notes = notesQuery.data ?? [];
  const selected = context.noteIds;
  const toggle = (id, checked) =>
    setContext((current) => ({
      ...current,
      noteIds: checked
        ? [...current.noteIds, id].slice(0, 10)
        : current.noteIds.filter((value) => value !== id),
    }));

  return (
    <fieldset>
      <legend className="mb-1 text-xs font-medium text-muted-foreground">Notes to scan (optional)</legend>
      {notesQuery.isPending && <p className="text-xs text-muted-foreground">Loading notes…</p>}
      {notesQuery.isError && <LoadError label="notes" onRetry={() => notesQuery.refetch()} />}
      {!notesQuery.isPending && !notesQuery.isError && notes.length === 0 && (
        <p className="text-xs text-muted-foreground">You have no notes yet. Create one in Notes first.</p>
      )}
      {notes.length > 0 && (
        <>
          <div className="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto rounded-lg border border-border/70 bg-background/50 p-2">
            {notes.map((note) => {
              const checked = selected.includes(note._id);
              return (
                <label
                  key={note._id}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs',
                    checked
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-muted',
                  )}
                >
                  <input
                    type="checkbox"
                    className="accent-primary"
                    checked={checked}
                    disabled={!checked && selected.length >= 10}
                    onChange={(event) => toggle(note._id, event.target.checked)}
                  />
                  <span className="max-w-40 truncate">{note.title || 'Untitled note'}</span>
                </label>
              );
            })}
          </div>
          <p className="mt-1 text-[12px] text-muted-foreground">
            Leave all unchecked to scan your latest 15 notes. Up to 10 selected.
          </p>
        </>
      )}
    </fieldset>
  );
}

export default function Assistant() {
  const [modeId, setModeId] = useState('ask');
  const [actionId, setActionId] = useState('ask');
  const [variant, setVariant] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [message, setMessage] = useState('');
  const [context, setContext] = useState(EMPTY_CONTEXT);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const threadEndRef = useRef(null);
  const composerRef = useRef(null);

  const conversationsQuery = useConversations();
  const conversationQuery = useConversation(activeId);
  const statusQuery = useAiStatus();
  const { send, remove } = useAiActions();

  const mode = findMode(modeId);
  const action = findAction(modeId, actionId);
  const conversations = conversationsQuery.data ?? [];
  const conversation = activeId ? conversationQuery.data : null;
  const messages = conversation?.messages ?? [];
  const selectedVariant = action.variants?.length ? variant || action.variants[0].id : '';

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: 'end' });
  }, [activeId, messages.length, send.isPending]);

  const changeMode = (nextModeId) => {
    const nextAction = findMode(nextModeId).actions[0];
    setModeId(nextModeId);
    setActionId(nextAction.id);
    setVariant(nextAction.variants?.[0]?.id ?? '');
    setContext(EMPTY_CONTEXT);
    send.reset();
  };

  const changeAction = (nextActionId) => {
    const nextAction = findAction(modeId, nextActionId);
    setActionId(nextActionId);
    setVariant(nextAction.variants?.[0]?.id ?? '');
    setContext(EMPTY_CONTEXT);
    send.reset();
  };

  const startNewChat = () => {
    setActiveId(null);
    setMessage('');
    setVariant(action.variants?.[0]?.id ?? '');
    setContext(EMPTY_CONTEXT);
    send.reset();
  };

  const openConversation = (item) => {
    setActiveId(item._id);
    const target = findMode(item.mode);
    const targetAction = target.actions[0];
    setModeId(target.id);
    setActionId(targetAction.id);
    setVariant(targetAction.variants?.[0]?.id ?? '');
    setMessage('');
    setContext(EMPTY_CONTEXT);
    send.reset();
  };

  const clearMessage = () => {
    setMessage('');
    composerRef.current?.focus();
  };

  const hasMessage = message.trim().length > 0;
  const hasContext = Boolean(
    (action.context === 'note' && context.noteId) ||
      (action.context === 'task' && context.taskId) ||
      (action.context === 'notes' && context.noteIds.length),
  );
  // These two actions can run without typed text: schedule plans today, notes uses the latest notes.
  const messageOptional = action.id === 'schedule' || action.id === 'notes_to_tasks';
  const canSubmit = !send.isPending && (hasMessage || hasContext || messageOptional);

  const onSubmit = (event) => {
    event.preventDefault();
    if (!canSubmit) return;

    const payload = { mode: modeId, action: actionId };
    if (hasMessage) payload.message = message.trim();
    if (activeId) payload.conversationId = activeId;
    if (action.context === 'note' && context.noteId) payload.noteId = context.noteId;
    if (action.context === 'task' && context.taskId) payload.taskId = context.taskId;
    if (action.context === 'date' && context.date) payload.date = context.date;
    if (action.context === 'notes' && context.noteIds.length) payload.noteIds = context.noteIds;
    if (selectedVariant) payload.variant = selectedVariant;

    send.mutate(payload, {
      onSuccess: ({ conversation: saved }) => {
        setActiveId(saved._id);
        setMessage('');
        setContext(EMPTY_CONTEXT);
      },
    });
  };

  const onKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (canSubmit) event.currentTarget.form?.requestSubmit();
    }
  };

  return (
    <>
      <PageHeader
        title="Assistant"
        description="Ask, draft and plan with AI. Nothing changes in your workspace until you confirm a proposal."
        actions={
          <Button variant="outline" onClick={startNewChat}>
            <Plus aria-hidden="true" /> New chat
          </Button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[256px_minmax(0,1fr)] lg:items-start">
        <aside className="min-w-0 lg:sticky lg:top-20 lg:self-start" aria-label="Conversation history">
          <Card className="flex max-h-64 flex-col overflow-hidden p-0 lg:max-h-[calc(100vh-11rem)]">
            <div className="flex items-center justify-between gap-2 border-b border-border/70 px-3.5 py-3">
              <h2 className="flex items-center gap-2 text-[13px] font-semibold">
                <History className="size-4 text-primary" strokeWidth={1.9} aria-hidden="true" />
                History
              </h2>
              {conversations.length > 0 && (
                <span className="rounded-full bg-muted px-2 py-0.5 text-[12px] font-medium tabular-nums text-muted-foreground">
                  {conversations.length}
                </span>
              )}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {conversationsQuery.isPending && (
                <div className="space-y-1.5 p-1" aria-busy="true">
                  {[0, 1, 2].map((index) => (
                    <Skeleton key={index} className="h-11 w-full" />
                  ))}
                </div>
              )}

              {conversationsQuery.isError && (
                <div className="space-y-2 p-2">
                  <p className="text-sm text-muted-foreground">Could not load history.</p>
                  <p className="text-xs text-muted-foreground">{conversationsQuery.error?.message}</p>
                  <Button variant="outline" size="sm" onClick={() => conversationsQuery.refetch()}>
                    Try again
                  </Button>
                </div>
              )}

              {!conversationsQuery.isPending && !conversationsQuery.isError && conversations.length === 0 && (
                <p className="px-3 py-8 text-center text-[13px] leading-relaxed text-muted-foreground">
                  No conversations yet. Send a message to start one.
                </p>
              )}

              <ul className="space-y-1">
                {conversations.map((item) => (
                  <li
                    key={item._id}
                    className={cn(
                      'group flex items-center gap-1 rounded-lg pr-1 transition-colors',
                      item._id === activeId
                        ? 'bg-primary/[0.08] ring-1 ring-inset ring-primary/15'
                        : 'hover:bg-muted/70',
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => openConversation(item)}
                      aria-current={item._id === activeId ? 'true' : undefined}
                      className="flex min-w-0 flex-1 flex-col items-start rounded-lg px-2.5 py-2 text-left"
                    >
                      <span
                        className={cn(
                          'w-full truncate text-[13px]',
                          item._id === activeId && 'font-medium text-primary',
                        )}
                      >
                        {item.title}
                      </span>
                      <span className="mt-0.5 truncate text-[12px] text-muted-foreground">
                        {findMode(item.mode).label} · {formatDistanceToNow(parseISO(item.updatedAt), { addSuffix: true })}
                      </span>
                    </button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 shrink-0 text-muted-foreground"
                      aria-label={`Delete conversation "${item.title}"`}
                      onClick={() => setDeleteTarget(item)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          </Card>
        </aside>

        <Card className="flex min-w-0 flex-col overflow-hidden p-0">
          <ProviderStatus query={statusQuery} />

          <div className="space-y-3 border-b border-border/70 bg-muted/20 p-3.5 sm:p-4">
            <div
              className="-mx-1 flex w-fit max-w-full gap-1 overflow-x-auto rounded-xl border border-border/70 bg-muted/50 p-1"
              role="group"
              aria-label="Assistant modes"
            >
              {AI_MODES.map((item) => {
                const Icon = item.icon;
                const selected = item.id === modeId;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    title={item.welcome}
                    onClick={() => changeMode(item.id)}
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors duration-150',
                      selected
                        ? 'bg-card text-foreground shadow-sm ring-1 ring-border/70'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Icon
                      className={cn('size-4', selected && 'text-primary')}
                      aria-hidden="true"
                    />{' '}
                    {item.label}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`${mode.label} actions`}>
              {mode.actions.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.id === actionId}
                  onClick={() => changeAction(item.id)}
                  className={cn(
                    'rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150',
                    item.id === actionId
                      ? 'border-primary/35 bg-primary/[0.09] text-primary'
                      : 'border-border/80 bg-card/60 text-muted-foreground hover:border-input hover:bg-card hover:text-foreground',
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <p className="text-xs leading-relaxed text-muted-foreground">{action.hint}</p>
          </div>

          <div
            className="min-h-[320px] space-y-4 overflow-y-auto bg-muted/15 p-3.5 sm:p-5 lg:h-[calc(100vh-37rem)] lg:max-h-[620px] lg:min-h-[320px]"
            aria-live="polite"
            aria-label="Conversation"
          >
            {activeId && conversationQuery.isPending ? (
              <div className="space-y-3" aria-busy="true">
                <Skeleton className="h-16 w-2/3" />
                <Skeleton className="ml-auto h-12 w-1/2" />
                <Skeleton className="h-24 w-3/4" />
              </div>
            ) : activeId && conversationQuery.isError ? (
              <EmptyState
                icon={AlertCircle}
                title="Could not load conversation"
                description={conversationQuery.error?.message ?? 'Something went wrong.'}
              >
                <Button variant="outline" size="sm" onClick={() => conversationQuery.refetch()}>
                  Try again
                </Button>
              </EmptyState>
            ) : messages.length === 0 && !send.isPending ? (
              <EmptyState icon={Sparkles} title={`${mode.label} mode`} description={mode.welcome} />
            ) : (
              messages.map((item) => (
                <MessageBubble
                  key={item._id ?? `${item.role}-${item.createdAt}`}
                  message={item}
                  conversationId={activeId}
                  onUseResult={(text) => {
                    setMessage(text);
                    composerRef.current?.focus();
                  }}
                />
              ))
            )}

            {send.isPending && (
              <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
                <Loader2 className="size-4 animate-spin" aria-hidden="true" /> Assistant is thinking…
              </div>
            )}
            <div ref={threadEndRef} />
          </div>

          <form onSubmit={onSubmit} className="space-y-2.5 border-t border-border/70 bg-background/45 p-3.5 sm:p-4">
            <ContextPicker action={action} context={context} setContext={setContext} />

            {action.variants?.length > 0 && (
              <div>
                <label
                  htmlFor="ai-variant"
                  className="mb-1 block text-xs font-medium text-muted-foreground"
                >
                  {actionId === 'grammar' ? 'Grammar style' : 'Summary style'}
                </label>
                <Select
                  id="ai-variant"
                  value={selectedVariant}
                  disabled={send.isPending}
                  onChange={(event) => setVariant(event.target.value)}
                  className="sm:max-w-60"
                >
                  {action.variants.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              </div>
            )}

            <label htmlFor="ai-message" className="sr-only">
              Message
            </label>
            <Textarea
              id="ai-message"
              ref={composerRef}
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              onKeyDown={onKeyDown}
              placeholder={action.placeholder}
              rows={3}
              maxLength={4000}
              disabled={send.isPending}
              aria-describedby="ai-composer-hint"
              className="min-h-[84px] resize-y bg-card text-[13.5px]"
            />

            {send.isError && (
              <p
                role="alert"
                className="rounded-lg border border-destructive/20 bg-destructive/[0.06] px-2.5 py-1.5 text-[13px] text-destructive"
              >
                {send.error.message}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <p id="ai-composer-hint" className="text-[12px] text-muted-foreground">
                Enter to send · Shift+Enter for a new line
              </p>
              <div className="flex items-center gap-1.5">
                {hasMessage && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={clearMessage}
                    disabled={send.isPending}
                  >
                    Clear
                  </Button>
                )}
                <Button type="submit" disabled={!canSubmit} className="min-w-20">
                  {send.isPending ? (
                    <Loader2 className="animate-spin" aria-hidden="true" />
                  ) : (
                    <Send aria-hidden="true" />
                  )}
                  {send.isPending ? 'Sending…' : 'Send'}
                </Button>
              </div>
            </div>
          </form>
        </Card>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete conversation?"
        description={
          deleteTarget
            ? `"${deleteTarget.title}" and its messages will be permanently deleted. Tasks, notes and documents you already confirmed are not affected.`
            : ''
        }
        confirmLabel="Delete"
        pending={remove.isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          remove.mutate(target._id, {
            onSuccess: () => {
              if (activeId === target._id) setActiveId(null);
            },
          });
        }}
      />
    </>
  );
}
