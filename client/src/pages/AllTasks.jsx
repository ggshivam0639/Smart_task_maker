import TaskPage from '../components/task/TaskPage.jsx';

export default function AllTasks() {
  return (
    <TaskPage
      title="All Tasks"
      description="Everything on your plate, in one place."
      view="all"
      emptyDescription="Create your first task with the box above."
    />
  );
}
