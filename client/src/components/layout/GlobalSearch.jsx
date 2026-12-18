import { useState } from 'react';
import { Search } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Input } from '../ui/input.jsx';

/** Global search. Enter opens the task list filtered by the same term. */
export default function GlobalSearch() {
  const navigate = useNavigate();
  const [term, setTerm] = useState('');

  const submit = (event) => {
    event.preventDefault();
    const query = term.trim();
    if (!query) return;
    navigate(`/tasks?q=${encodeURIComponent(query)}`);
  };

  return (
    <form onSubmit={submit} className="relative w-full max-w-xs" role="search">
      <Search
        className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        placeholder="Search tasks"
        aria-label="Search all tasks"
        className="h-9 border-border/70 bg-muted/50 pl-8 text-[13px] shadow-none focus-visible:bg-card"
      />
    </form>
  );
}
