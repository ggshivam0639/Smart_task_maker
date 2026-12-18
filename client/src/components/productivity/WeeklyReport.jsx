import { useState } from 'react';
import { addWeeks, format, parseISO, startOfWeek } from 'date-fns';
import { AlertCircle, ChevronLeft, ChevronRight, TrendingUp } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
} from 'recharts';
import { useWeeklyReport } from '../../hooks/useProductivity.js';
import {
  formatDateRange,
  formatDuration,
  toDateKey,
  WEEK_OPTIONS,
} from '../../lib/productivity.js';
import { EmptyState } from '../common/EmptyState.jsx';
import { Button } from '../ui/button.jsx';
import { Card, CardDescription, CardTitle } from '../ui/card.jsx';
import { Skeleton } from '../ui/skeleton.jsx';

const ZERO_TOTALS = {
  tasksCompleted: 0,
  tasksCreated: 0,
  focusMinutes: 0,
  focusSessions: 0,
  habitsChecked: 0,
};

function ReportChart({ title, data, dataKey, color, unit }) {
  return (
    <div className="rounded-xl border border-border/70 bg-muted/20 p-3.5">
      <p className="mb-2 text-xs font-medium text-muted-foreground">{title}</p>
      <div className="h-44 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
            <CartesianGrid
              vertical={false}
              stroke="var(--border)"
              strokeDasharray="3 5"
              strokeOpacity={0.7}
            />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            />
            <Tooltip
              cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
              contentStyle={{
                background: 'var(--card)',
                border: '1px solid var(--border)',
                borderRadius: 10,
                boxShadow: 'var(--shadow-pop)',
                fontSize: 12,
              }}
              labelFormatter={(_, payload) => {
                const date = payload?.[0]?.payload?.date;
                return date ? format(parseISO(date), 'EEEE d MMM') : '';
              }}
              formatter={(value) => [`${value} ${unit}`, '']}
            />
            <Bar dataKey={dataKey} fill={color} radius={[5, 5, 2, 2]} maxBarSize={34} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export default function WeeklyReport() {
  const [weekOffset, setWeekOffset] = useState(0);

  const anchor = addWeeks(startOfWeek(new Date(), WEEK_OPTIONS), weekOffset);
  const from = toDateKey(anchor);
  const to = toDateKey(new Date(anchor.getTime() + 6 * 86_400_000));
  const { data, isPending, isError, error, refetch } = useWeeklyReport(from, to);

  const totals = data?.totals ?? ZERO_TOTALS;
  const days = (data?.days ?? []).map((day) => ({
    ...day,
    label: format(parseISO(day.date), 'EEE'),
  }));

  const tiles = [
    { label: 'Tasks completed', value: totals.tasksCompleted },
    { label: 'Tasks created', value: totals.tasksCreated },
    {
      label: 'Focus time',
      value: formatDuration(totals.focusMinutes),
      note: `${totals.focusSessions} session${totals.focusSessions === 1 ? '' : 's'}`,
    },
    { label: 'Habit check-ins', value: totals.habitsChecked },
  ];

  return (
    <Card>
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2.5">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/[0.08] text-primary ring-1 ring-inset ring-primary/10">
              <TrendingUp className="size-4" strokeWidth={1.9} aria-hidden="true" />
            </span>
            Weekly report
          </CardTitle>
          <CardDescription>
            {formatDateRange(anchor, new Date(anchor.getTime() + 6 * 86_400_000))}
          </CardDescription>
        </div>

        <div className="flex items-center gap-1 rounded-xl border border-border/70 bg-muted/40 p-1">
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Previous week"
            onClick={() => setWeekOffset((current) => current - 1)}
          >
            <ChevronLeft />
          </Button>
          <Button
            variant={weekOffset === 0 ? 'default' : 'ghost'}
            size="sm"
            className="h-8 rounded-lg px-3 text-xs"
            onClick={() => setWeekOffset(0)}
          >
            This week
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-8"
            aria-label="Next week"
            onClick={() => setWeekOffset((current) => current + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
      </div>

      {isPending ? (
        <div className="space-y-4" aria-busy="true">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[0, 1, 2, 3].map((index) => (
              <Skeleton key={index} className="h-20 w-full rounded-xl" />
            ))}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Skeleton className="h-56 w-full rounded-xl" />
            <Skeleton className="h-56 w-full rounded-xl" />
          </div>
        </div>
      ) : isError ? (
        <EmptyState
          icon={AlertCircle}
          title="Could not load your weekly report"
          description={error?.message ?? 'Something went wrong.'}
          className="py-10"
        >
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            Try again
          </Button>
        </EmptyState>
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-border/70 bg-border/70 lg:grid-cols-4">
            {tiles.map((tile) => (
              <div key={tile.label} className="bg-card p-4">
                <dt className="text-[12px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
                  {tile.label}
                </dt>
                <dd className="mt-2 text-[1.75rem] font-bold leading-none tracking-[-0.03em] tabular-nums">
                  {tile.value}
                </dd>
                {tile.note && <dd className="mt-1.5 text-xs text-muted-foreground">{tile.note}</dd>}
              </div>
            ))}
          </dl>

          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <ReportChart
              title="Tasks completed per day"
              data={days}
              dataKey="tasksCompleted"
              color="var(--primary)"
              unit="completed"
            />
            <ReportChart
              title="Focus minutes per day"
              data={days}
              dataKey="focusMinutes"
              color="var(--success)"
              unit="min"
            />
          </div>
        </>
      )}
    </Card>
  );
}
