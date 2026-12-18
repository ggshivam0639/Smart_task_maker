import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  archiveNoteSchema,
  createNoteSchema,
  listNotesQuery,
  noteParams,
  updateNoteSchema,
} from '../validation/note.schema.js';
import * as notes from '../controllers/note.controller.js';

export const noteRouter = Router();

noteRouter.use(requireAuth);

noteRouter.get('/', validate({ query: listNotesQuery }), notes.list);
noteRouter.post('/', validate({ body: createNoteSchema }), notes.create);
// Must come before /:id, otherwise "tags" is read as an id.
noteRouter.get('/tags', notes.tags);

noteRouter.get('/:id', validate({ params: noteParams }), notes.get);
noteRouter.patch('/:id', validate({ params: noteParams, body: updateNoteSchema }), notes.update);
noteRouter.delete('/:id', validate({ params: noteParams }), notes.remove);
noteRouter.patch(
  '/:id/archive',
  validate({ params: noteParams, body: archiveNoteSchema }),
  notes.setArchived,
);
