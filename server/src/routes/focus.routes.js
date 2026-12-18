import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { logFocusSchema } from '../validation/productivity.schema.js';
import * as productivity from '../controllers/productivity.controller.js';

export const focusRouter = Router();

focusRouter.use(requireAuth);

focusRouter.post('/sessions', validate({ body: logFocusSchema }), productivity.logFocus);
