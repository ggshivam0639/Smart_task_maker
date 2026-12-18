import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { useDebounce } from '../../hooks/useDebounce.js';
import { PRIORITIES, PRIORITY_LABELS, SORTS, STATUSES, STATUS_LABELS } from '../../lib/tasks.js';
import { Input } from '../ui/input.jsx';
import { Select } from '../ui/select.jsx';

export default function TaskFilters({ filters, onFilterChange }) {
  const [search, setSearch] = useState(filters.q ?? '');
  const debounced = useDebounce(search, 300);

  // Follow searches that arrive from elsewhere (global search, back button).
  useEffect(() => {
    setSearch(filters.q ?? '');
  }, [filters.q]);

  useEffect(() => {
    if (debounced !== filters.q) onFilterChange({ q: debounced });
  }, [debounced, filters.q, onFilterChange]);

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-card/70 p-2 shadow-[var(--shadow-card)]">
      <div className="relative min-w-48 flex-1">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search tasks"
          aria-label="Search tasks"
          className="pl-8"
        />
      </div>

      <Select
        aria-label="Filter by status"
        value={filters.status}
        onChange={(event) => onFilterChange({ status: event.target.value })}
        className="w-auto min-w-32 text-[13px]"
      >
        <option value="">All statuses</option>
        {STATUSES.map((status) => (
          <option key={status} value={status}>
            {STATUS_LABELS[status]}
          </option>
        ))}
      </Select>

      <Select
        aria-label="Filter by priority"
        value={filters.priority}
        onChange={(event) => onFilterChange({ priority: event.target.value })}
        className="w-auto min-w-32 text-[13px]"
      >
        <option value="">All priorities</option>
        {PRIORITIES.map((priority) => (
          <option key={priority} value={priority}>
            {PRIORITY_LABELS[priority]}
          </option>
        ))}
      </Select>

      <Select
        aria-label="Sort tasks"
        value={filters.sort}
        onChange={(event) => onFilterChange({ sort: event.target.value })}
        className="w-auto min-w-36 text-[13px]"
      >
        <option value="">Default order</option>
        {SORTS.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </Select>
    </div>
  );
}
