import TaskPage from '../components/task/TaskPage.jsx';

export default function Completed() {
  return (
    <TaskPage
      title="Completed"
      description="Everything you have finished."
      view="completed"
      emptyDescription="Completed tasks will show up here."
    />
  );
}
