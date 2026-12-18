import { Inbox } from 'lucide-react';
import { EmptyState } from '../common/EmptyState.jsx';
import { Button } from '../ui/button.jsx';
import { Card } from '../ui/card.jsx';
import { Skeleton } from '../ui/skeleton.jsx';
import TaskCard from './TaskCard.jsx';

export default function TaskList({
  tasks,
  isPending,
  isError,
  error,
  onRetry,
  onOpen,
  onEdit,
  emptyTitle = 'No tasks here',
  emptyDescription = 'Create a task to get started.',
}) {
  if (isPending) {
    return (
      <div className="space-y-2" aria-busy="true">
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} className="h-[68px] w-full rounded-xl" />
        ))}
      </div>
    );
  }

  if (isError) {
    return (
      <Card className="p-0">
        <EmptyState
          icon={Inbox}
          title="Could not load tasks"
          description={error?.message ?? 'Something went wrong.'}
        >
          {onRetry && (
            <Button variant="outline" onClick={onRetry}>
              Try again
            </Button>
          )}
        </EmptyState>
      </Card>
    );
  }

  if (tasks.length === 0) {
    return (
      <Card className="p-0">
        <EmptyState icon={Inbox} title={emptyTitle} description={emptyDescription} />
      </Card>
    );
  }

  return (
    <ul className="space-y-2">
      {tasks.map((task) => (
        <li key={task._id}>
          <TaskCard task={task} onOpen={onOpen} onEdit={onEdit} />
        </li>
      ))}
    </ul>
  );
}
