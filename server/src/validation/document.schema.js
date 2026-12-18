import { z } from 'zod';
import { folderRef, objectId } from './common.js';

const boolString = z.enum(['true', 'false']).transform((value) => value === 'true');

export const createDocumentSchema = z.object({
  title: z.string().trim().max(200).optional(),
  contentHtml: z.string().max(500_000).optional(),
  folderId: objectId.nullable().optional(),
});

export const updateDocumentSchema = createDocumentSchema
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: 'No changes provided' });

export const archiveDocumentSchema = z.object({ archived: z.boolean() });

export const documentParams = z.object({ id: objectId });

export const listDocumentsQuery = z.object({
  q: z.string().trim().max(100).optional(),
  folderId: folderRef.optional(),
  archived: boolString.optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});
