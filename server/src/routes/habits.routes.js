import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createHabitSchema,
  habitParams,
  listHabitsQuery,
  setCheckinSchema,
} from '../validation/productivity.schema.js';
import * as productivity from '../controllers/productivity.controller.js';

export const habitRouter = Router();

habitRouter.use(requireAuth);

habitRouter.get('/', validate({ query: listHabitsQuery }), productivity.listHabits);
habitRouter.post('/', validate({ body: createHabitSchema }), productivity.createHabit);
habitRouter.delete('/:id', validate({ params: habitParams }), productivity.deleteHabit);
habitRouter.patch(
  '/:id/checkins',
  validate({ params: habitParams, body: setCheckinSchema }),
  productivity.setCheckin,
);
