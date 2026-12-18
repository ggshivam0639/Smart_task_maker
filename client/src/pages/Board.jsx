import TaskPage from '../components/task/TaskPage.jsx';

export default function Board() {
  return (
    <TaskPage
      title="Board"
      description="Tasks grouped by status."
      view="all"
      variant="board"
      showFilters={false}
    />
  );
}
