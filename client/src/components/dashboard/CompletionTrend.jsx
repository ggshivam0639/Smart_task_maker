import { format, parseISO } from 'date-fns';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis } from 'recharts';
import { Card, CardDescription, CardTitle } from '../ui/card.jsx';
import { Skeleton } from '../ui/skeleton.jsx';

export default function CompletionTrend({ trend = [], isPending }) {
  const total = trend.reduce((sum, day) => sum + day.completed, 0);

  return (
    <Card className="flex h-full flex-col">
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="space-y-1">
          <CardTitle>Completed this week</CardTitle>
          <CardDescription>
            {isPending
              ? 'Loading your progress...'
              : `${total} task${total === 1 ? '' : 's'} finished in the last 7 days`}
          </CardDescription>
        </div>
        {!isPending && (
          <span
            className="font-display text-[1.85rem] font-bold leading-none tracking-[-0.03em] tabular-nums text-foreground"
            aria-hidden="true"
          >
            {total}
          </span>
        )}
      </div>

      {isPending ? (
        <Skeleton className="h-44 w-full flex-1" />
      ) : (
        <div className="h-44 w-full flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={trend} margin={{ top: 8, right: 4, left: 4, bottom: 0 }}>
              <CartesianGrid
                vertical={false}
                stroke="var(--border)"
                strokeDasharray="3 5"
                strokeOpacity={0.7}
              />
              <XAxis
                dataKey="date"
                tickFormatter={(date) => format(parseISO(date), 'EEE')}
                tickLine={false}
                axisLine={false}
                tickMargin={8}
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
                labelFormatter={(date) => format(parseISO(date), 'EEEE, d MMM')}
                formatter={(value) => [`${value} completed`, '']}
              />
              <Bar dataKey="completed" fill="var(--primary)" radius={[6, 6, 2, 2]} maxBarSize={34} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      <Link
        to="/productivity"
        className="mt-3 inline-flex w-fit items-center gap-1.5 text-xs font-medium text-primary underline-offset-4 hover:underline"
      >
        Open productivity report
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </Card>
  );
}
