import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { reportQuery, summaryQuery } from '../validation/stats.schema.js';
import * as stats from '../controllers/stats.controller.js';

export const statsRouter = Router();

statsRouter.use(requireAuth);
statsRouter.get('/summary', validate({ query: summaryQuery }), stats.summary);
statsRouter.get('/report', validate({ query: reportQuery }), stats.report);
