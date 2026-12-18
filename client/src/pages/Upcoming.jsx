import TaskPage from '../components/task/TaskPage.jsx';

export default function Upcoming() {
  return (
    <TaskPage
      title="Upcoming"
      description="Everything scheduled ahead of you."
      view="upcoming"
      emptyDescription="Tasks with a future due date will appear here."
    />
  );
}
