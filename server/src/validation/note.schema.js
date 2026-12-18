import { z } from 'zod';
import { folderRef, objectId } from './common.js';

const boolString = z.enum(['true', 'false']).transform((value) => value === 'true');

const tagList = z
  .array(z.string().trim().min(1).max(30))
  .max(10, 'At most 10 tags')
  .transform((tags) => [...new Set(tags.map((tag) => tag.toLowerCase()))]);

export const createNoteSchema = z.object({
  title: z.string().trim().max(200).optional(),
  content: z.string().max(100_000).optional(),
  folderId: objectId.nullable().optional(),
  tags: tagList.optional(),
  pinned: z.boolean().optional(),
});

export const updateNoteSchema = createNoteSchema
  .strict()
  .refine((data) => Object.keys(data).length > 0, { message: 'No changes provided' });

export const archiveNoteSchema = z.object({ archived: z.boolean() });

export const noteParams = z.object({ id: objectId });

export const listNotesQuery = z.object({
  q: z.string().trim().max(100).optional(),
  folderId: folderRef.optional(),
  tag: z.string().trim().max(30).optional(),
  archived: boolString.optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
});

export const folderSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(60),
});

export const folderParams = z.object({ id: objectId });
