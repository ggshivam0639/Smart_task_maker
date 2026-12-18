import { useState } from 'react';
import { Check, Loader2, Sparkles } from 'lucide-react';
import { useApplyProposal } from '../../hooks/useAi.js';
import {
  proposalActionLabel,
  proposalConfirmDescription,
  proposalConfirmTitle,
} from '../../lib/ai.js';
import { formatTaskDue } from '../../lib/tasks.js';
import { sanitizeHtml } from '../../lib/export.js';
import ConfirmDialog from '../common/ConfirmDialog.jsx';
import { Badge } from '../ui/badge.jsx';
import { Button } from '../ui/button.jsx';

const PRIORITY_TONES = { low: 'low', medium: 'medium', high: 'high', urgent: 'urgent' };

function formatDue(task) {
  return formatTaskDue(task, { dateFormat: 'EEE, MMM d', timeFormat: 'h:mm a', separator: ' · ' });
}

function PreviewPanel({ children, className }) {
  return (
    <div
      className={`max-h-56 overflow-y-auto rounded-lg border border-border/70 bg-background/70 p-3 ${className ?? ''}`}
    >
      {children}
    </div>
  );
}

function TaskPreview({ task }) {
  const due = formatDue(task);
  const subtasks = task.subtasks ?? [];
  return (
    <li className="rounded-lg border border-border/70 bg-card p-3 shadow-[var(--shadow-card)]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="break-words text-[13.5px] font-medium">{task.title}</span>
        <Badge tone={PRIORITY_TONES[task.priority] ?? 'neutral'}>{task.priority}</Badge>
        {due && <span className="text-xs tabular-nums text-muted-foreground">Due {due}</span>}
      </div>
      {task.description && (
        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{task.description}</p>
      )}
      {subtasks.length > 0 && (
        <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
          {subtasks.map((step, index) => (
            <li key={index}>{step.title}</li>
          ))}
        </ul>
      )}
      {task.sourceNoteTitle && (
        <p className="mt-1.5 text-[12px] text-muted-foreground">
          From note “{task.sourceNoteTitle}”
        </p>
      )}
    </li>
  );
}

function ProposalPreview({ proposal }) {
  const { type, data } = proposal;

  if (type === 'create_tasks') {
    return (
      <ul className="space-y-2">
        {data.tasks.map((task, index) => (
          <TaskPreview key={index} task={task} />
        ))}
      </ul>
    );
  }

  if (type === 'add_subtasks') {
    return (
      <div>
        <p className="text-[13px] text-muted-foreground">
          Subtasks for <span className="font-medium text-foreground">{data.taskTitle}</span>
        </p>
        <ol className="mt-1.5 list-decimal space-y-1 pl-5 text-[13px]">
          {data.subtasks.map((title, index) => (
            <li key={index}>{title}</li>
          ))}
        </ol>
      </div>
    );
  }

  if (type === 'create_note') {
    return (
      <div>
        <p className="break-words text-sm font-medium">{data.title}</p>
        <PreviewPanel className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-muted-foreground">
          {data.content}
        </PreviewPanel>
      </div>
    );
  }

  if (type === 'create_document') {
    return (
      <div>
        <p className="break-words text-sm font-medium">{data.title}</p>
        <div
          className="mt-2 max-h-56 overflow-y-auto rounded-lg border border-border/70 bg-background/70 p-3 text-xs leading-relaxed [&_h1]:mb-1 [&_h1]:text-base [&_h1]:font-semibold [&_h2]:mb-1 [&_h2]:mt-2 [&_h2]:text-sm [&_h2]:font-semibold [&_li]:ml-4 [&_ol]:list-decimal [&_p]:my-1 [&_ul]:list-disc"
          // Defense in depth: the server already sanitized this HTML, and the renderer strips it again.
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(data.contentHtml) }}
        />
      </div>
    );
  }

  return null;
}

/** A change the assistant proposes. It is only applied after the user confirms the dialog. */
export default function ProposalCard({ conversationId, proposal }) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const apply = useApplyProposal();
  const applied = Boolean(proposal.appliedAt);
  const pending = apply.isPending;

  return (
    <div
      className="mt-3 overflow-hidden rounded-xl border border-primary/25 bg-primary/[0.035]"
      data-testid="proposal-card"
    >
      <div className="flex items-start justify-between gap-2 border-b border-primary/15 bg-primary/[0.055] px-3.5 py-2.5">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-primary">
            <Sparkles className="size-3.5" aria-hidden="true" />
            Proposed change
          </p>
          <p className="mt-0.5 break-words text-sm font-semibold">{proposal.label}</p>
        </div>
        {applied && (
          <Badge tone="success" className="shrink-0 gap-1">
            <Check className="size-3" aria-hidden="true" /> Applied
          </Badge>
        )}
      </div>

      <div className="p-3.5">
        <ProposalPreview proposal={proposal} />

        {apply.isError && (
          <p
            role="alert"
            className="mt-2.5 rounded-lg border border-destructive/20 bg-destructive/[0.06] px-2.5 py-1.5 text-xs text-destructive"
          >
            {apply.error.message}
          </p>
        )}

        {!applied && (
          <div className="mt-3.5 flex flex-wrap items-center gap-x-2.5 gap-y-2">
            <Button size="sm" disabled={pending} onClick={() => setConfirmOpen(true)}>
              {pending ? <Loader2 className="animate-spin" aria-hidden="true" /> : <Check aria-hidden="true" />}
              {pending ? 'Applying…' : proposalActionLabel(proposal.type)}
            </Button>
            <span className="text-xs text-muted-foreground">Nothing is saved until you confirm.</span>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title={proposalConfirmTitle(proposal)}
        description={proposalConfirmDescription(proposal)}
        confirmLabel={proposalActionLabel(proposal.type)}
        confirmVariant="default"
        pending={pending}
        onConfirm={() => apply.mutate({ conversationId, proposal })}
      />
    </div>
  );
}
