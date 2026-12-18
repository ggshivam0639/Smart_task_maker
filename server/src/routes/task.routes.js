import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  archiveSchema,
  createTaskSchema,
  listTasksQuery,
  statusSchema,
  subtaskParams,
  subtaskSchema,
  taskParams,
  updateSubtaskSchema,
  updateTaskSchema,
} from '../validation/task.schema.js';
import * as tasks from '../controllers/task.controller.js';

export const taskRouter = Router();

taskRouter.use(requireAuth);

taskRouter.get('/', validate({ query: listTasksQuery }), tasks.list);
taskRouter.post('/', validate({ body: createTaskSchema }), tasks.create);

taskRouter.get('/:id', validate({ params: taskParams }), tasks.get);
taskRouter.patch('/:id', validate({ params: taskParams, body: updateTaskSchema }), tasks.update);
taskRouter.delete('/:id', validate({ params: taskParams }), tasks.remove);

taskRouter.patch(
  '/:id/status',
  validate({ params: taskParams, body: statusSchema }),
  tasks.setStatus,
);
taskRouter.patch(
  '/:id/archive',
  validate({ params: taskParams, body: archiveSchema }),
  tasks.setArchived,
);

taskRouter.post(
  '/:id/subtasks',
  validate({ params: taskParams, body: subtaskSchema }),
  tasks.addSubtask,
);
taskRouter.patch(
  '/:id/subtasks/:subtaskId',
  validate({ params: subtaskParams, body: updateSubtaskSchema }),
  tasks.updateSubtask,
);
taskRouter.delete(
  '/:id/subtasks/:subtaskId',
  validate({ params: subtaskParams }),
  tasks.removeSubtask,
);
