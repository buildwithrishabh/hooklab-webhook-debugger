import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const listUsersQuerySchema = {
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    search: z.string().trim().max(100).optional(),
    isSuspended: z
      .enum(['true', 'false'])
      .transform((val) => val === 'true')
      .optional(),
  }),
};

export const suspendUserSchema = {
  params: z.object({
    userId: z.string().regex(objectIdRegex, 'Invalid user identifier'),
  }),
  body: z
    .object({
      isSuspended: z.boolean(),
      reason: z.string().trim().max(500).nullable().optional(),
    })
    .strict(),
};
