import { PageHeader } from '../components/common/PageHeader.jsx';
import FocusTimer from '../components/productivity/FocusTimer.jsx';
import HabitTracker from '../components/productivity/HabitTracker.jsx';
import WeeklyReport from '../components/productivity/WeeklyReport.jsx';

export default function Productivity() {
  return (
    <>
      <PageHeader
        title="Productivity"
        description="Focus sessions, habits and a weekly report built from your real activity."
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <FocusTimer />
        <HabitTracker />
        <div className="lg:col-span-2">
          <WeeklyReport />
        </div>
      </div>
    </>
  );
}
