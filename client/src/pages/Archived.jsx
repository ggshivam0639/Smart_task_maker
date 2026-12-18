import TaskPage from '../components/task/TaskPage.jsx';

export default function Archived() {
  return (
    <TaskPage
      title="Archived"
      description="Tasks you have put away. Restore any of them at any time."
      view="archived"
      emptyDescription="Archived tasks will appear here."
    />
  );
}
