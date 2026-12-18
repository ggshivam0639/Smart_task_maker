import { useState } from 'react';
import {
  CalendarClock,
  Check,
  Copy,
  Eye,
  EyeOff,
  FileText,
  ListOrdered,
  ListTodo,
  Replace,
  StickyNote,
} from 'lucide-react';
import { variantLabel } from '../../lib/ai.js';
import Markdown from '../notes/Markdown.jsx';
import { Badge } from '../ui/badge.jsx';
import { Button } from '../ui/button.jsx';

const MATCH_META = {
  task: { icon: ListTodo, tone: 'info', label: 'Task' },
  note: { icon: StickyNote, tone: 'medium', label: 'Note' },
  document: { icon: FileText, tone: 'low', label: 'Document' },
};

const PANEL = 'mt-3 rounded-xl border border-border/70 bg-background/70 p-3';

/** Structured cards for assistant results that are not proposals (text, steps, schedule, search). */
export default function ResultCard({ result, onUseResult }) {
  const [showOriginal, setShowOriginal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  if (!result) return null;

  if (result.kind === 'text') {
    const text = result.text ?? '';
    const original = result.original ?? '';
    const variantName = variantLabel(result);

    const copy = async () => {
      try {
        if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
        await navigator.clipboard.writeText(text);
        setCopied(true);
        setCopyFailed(false);
      } catch {
        setCopied(false);
        setCopyFailed(true);
      }
    };

    return (
      <div className="rounded-xl border border-border/70 bg-background/70 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
            <Check className="size-3.5" aria-hidden="true" /> {result.label || 'Result'}
          </p>
          {variantName && (
            <span className="rounded-full bg-primary/[0.08] px-2 py-0.5 text-[11px] font-medium text-primary ring-1 ring-inset ring-primary/15">
              {variantName}
            </span>
          )}
        </div>

        <div className="text-[13.5px] leading-relaxed">
          <Markdown content={text} />
        </div>

        {showOriginal && original && (
          <div className="mt-3 rounded-lg border border-border/70 bg-muted/40 p-2.5">
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
              Original
            </p>
            <p className="whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-muted-foreground">
              {original}
            </p>
          </div>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Button type="button" variant="outline" size="sm" onClick={copy}>
            {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
            {copied ? 'Copied' : 'Copy'}
          </Button>
          {onUseResult && text && (
            <Button type="button" variant="outline" size="sm" onClick={() => onUseResult(text)}>
              <Replace aria-hidden="true" />
              Replace original
            </Button>
          )}
          {original && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              aria-expanded={showOriginal}
              onClick={() => setShowOriginal((value) => !value)}
            >
              {showOriginal ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
              {showOriginal ? 'Hide original' : 'Show original'}
            </Button>
          )}
          {copyFailed && (
            <span role="alert" className="text-[12px] text-destructive">
              Copy failed — select the text and copy manually.
            </span>
          )}
        </div>
      </div>
    );
  }

  if (result.kind === 'list') {
    return (
      <div className={PANEL}>
        <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          <ListOrdered className="size-3.5" aria-hidden="true" /> Suggested steps
        </p>
        <ol className="list-decimal space-y-1.5 pl-5 text-[13px] leading-relaxed marker:text-muted-foreground">
          {result.items.map((item, index) => (
            <li key={index} className="pl-0.5">
              {item}
            </li>
          ))}
        </ol>
      </div>
    );
  }

  if (result.kind === 'schedule') {
    if (!result.blocks?.length) return null;
    return (
      <div className={PANEL}>
        <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">
          <CalendarClock className="size-3.5" aria-hidden="true" />
          {result.date} · {result.blocks.length} block{result.blocks.length === 1 ? '' : 's'}
        </p>
        <ul className="space-y-1.5">
          {result.blocks.map((block, index) => (
            <li key={index} className="flex items-start gap-2.5 text-[13px]">
              <span className="shrink-0 rounded-md bg-primary/10 px-1.5 py-0.5 font-mono text-[12px] font-medium tabular-nums text-primary ring-1 ring-inset ring-primary/10">
                {block.start}–{block.end}
              </span>
              <span className="min-w-0 break-words pt-0.5">{block.title}</span>
            </li>
          ))}
        </ul>
      </div>
    );
  }

  if (result.kind === 'search') {
    if (!result.matches?.length) return null;
    return (
      <div className="mt-3 space-y-1.5">
        {result.matches.map((match) => {
          const meta = MATCH_META[match.type] ?? MATCH_META.note;
          const Icon = meta.icon;
          return (
            <div
              key={`${match.type}-${match.id}`}
              className="flex items-start gap-2.5 rounded-lg border border-border/70 bg-background/70 p-2.5"
            >
              <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-medium">
                  <span className="break-words">{match.title}</span>
                  <Badge tone={meta.tone}>{meta.label}</Badge>
                </p>
                {match.excerpt && (
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{match.excerpt}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return null;
}
