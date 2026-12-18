import TaskPage from '../components/task/TaskPage.jsx';

export default function MyDay() {
  return (
    <TaskPage
      title="My Day"
      description="Tasks due today, in your timezone."
      view="today"
      emptyDescription="Nothing is due today. Enjoy the breathing room."
    />
  );
}
