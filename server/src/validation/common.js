import { z } from 'zod';

export const objectId = z
  .string()
  .regex(/^[0-9a-fA-F]{24}$/, 'Invalid id')
  .describe('MongoDB ObjectId');

// `none` selects items that are not in any folder.
export const folderRef = z.union([objectId, z.literal('none')]);
