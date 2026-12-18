import { formatDistanceToNow, parseISO } from 'date-fns';
import { Bot, User } from 'lucide-react';
import { cn } from '../../lib/utils.js';
import Markdown from '../notes/Markdown.jsx';
import { Badge } from '../ui/badge.jsx';
import ProposalCard from './ProposalCard.jsx';
import ResultCard from './ResultCard.jsx';

const RESULT_KINDS = new Set(['list', 'schedule', 'search']);

function timeAgo(iso) {
  if (!iso) return '';
  const date = parseISO(iso);
  return Number.isNaN(date.getTime()) ? '' : formatDistanceToNow(date, { addSuffix: true });
}

export default function MessageBubble({ message, conversationId, onUseResult }) {
  const isUser = message.role === 'user';
  const time = timeAgo(message.createdAt);
  const isTextResult = !isUser && message.result?.kind === 'text';

  return (
    <div className={cn('flex gap-2.5', isUser && 'flex-row-reverse')}>
      <div
        className={cn(
          'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full ring-1 ring-inset',
          isUser
            ? 'bg-muted text-muted-foreground ring-border/70'
            : 'bg-primary/[0.09] text-primary ring-primary/15',
        )}
        aria-hidden="true"
      >
        {isUser ? <User className="size-3.5" /> : <Bot className="size-3.5" />}
      </div>

      <div className="min-w-0 max-w-[min(100%,44rem)] flex-1">
        <div
          className={cn(
            'flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground',
            isUser && 'justify-end',
          )}
        >
          <span className="font-medium text-foreground/80">{isUser ? 'You' : 'Assistant'}</span>
          {!isUser && message.provider === 'stub' && <Badge tone="neutral">Demo provider</Badge>}
          {time && <span>{time}</span>}
        </div>

        <div
          className={cn(
            'mt-1.5 w-full rounded-2xl px-3.5 py-2.5',
            isUser
              ? 'rounded-tr-md bg-primary text-primary-foreground shadow-sm'
              : 'rounded-tl-md border border-border/70 bg-card shadow-[var(--shadow-card)]',
          )}
        >
          {isUser ? (
            <p className="whitespace-pre-wrap text-[13.5px] leading-relaxed">{message.content}</p>
          ) : (
            <>
              {isTextResult ? (
                <ResultCard result={message.result} onUseResult={onUseResult} />
              ) : (
                <>
                  <Markdown content={message.content ?? ''} />
                  {RESULT_KINDS.has(message.result?.kind) && <ResultCard result={message.result} />}
                </>
              )}
              {(message.proposals ?? []).map((proposal) => (
                <ProposalCard key={proposal.id} conversationId={conversationId} proposal={proposal} />
              ))}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
