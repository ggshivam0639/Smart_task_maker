import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  archiveDocumentSchema,
  createDocumentSchema,
  documentParams,
  listDocumentsQuery,
  updateDocumentSchema,
} from '../validation/document.schema.js';
import * as documents from '../controllers/document.controller.js';

export const documentRouter = Router();

documentRouter.use(requireAuth);

documentRouter.get('/', validate({ query: listDocumentsQuery }), documents.list);
documentRouter.post('/', validate({ body: createDocumentSchema }), documents.create);
documentRouter.get('/:id', validate({ params: documentParams }), documents.get);
documentRouter.patch(
  '/:id',
  validate({ params: documentParams, body: updateDocumentSchema }),
  documents.update,
);
documentRouter.delete('/:id', validate({ params: documentParams }), documents.remove);
documentRouter.patch(
  '/:id/archive',
  validate({ params: documentParams, body: archiveDocumentSchema }),
  documents.setArchived,
);
