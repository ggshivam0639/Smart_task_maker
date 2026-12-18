import { useState } from 'react';
import { Plus } from 'lucide-react';
import { useTaskActions } from '../../hooks/useTasks.js';
import { cn } from '../../lib/utils.js';
import { Button } from '../ui/button.jsx';
import { Input } from '../ui/input.jsx';

export default function QuickAdd({ className }) {
  const { create } = useTaskActions();
  const [title, setTitle] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    const value = title.trim();
    if (!value) return;
    try {
      await create.mutateAsync({ title: value });
      setTitle('');
    } catch {
      // The input keeps its text so nothing typed is lost.
    }
  };

  return (
    <form
      onSubmit={submit}
      className={cn(
        'flex w-full items-center gap-2 rounded-xl border border-border/80 bg-card p-1.5 pl-3.5 shadow-[var(--shadow-card)] transition-[border-color,box-shadow] duration-150 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/15',
        className,
      )}
    >
      <Input
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Add a task and press Enter"
        aria-label="Quick add task"
        className="h-8 border-0 bg-transparent px-0 shadow-none focus-visible:ring-0"
      />
      <Button
        type="submit"
        size="icon"
        aria-label="Add task"
        disabled={!title.trim() || create.isPending}
        className="size-8 shrink-0 rounded-lg"
      >
        <Plus />
      </Button>
    </form>
  );
}
