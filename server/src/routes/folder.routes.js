import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { folderParams, folderSchema } from '../validation/note.schema.js';
import * as folders from '../controllers/folder.controller.js';

export const folderRouter = Router();

folderRouter.use(requireAuth);

folderRouter.get('/', folders.list);
folderRouter.post('/', validate({ body: folderSchema }), folders.create);
folderRouter.patch(
  '/:id',
  validate({ params: folderParams, body: folderSchema }),
  folders.rename,
);
folderRouter.delete('/:id', validate({ params: folderParams }), folders.remove);
