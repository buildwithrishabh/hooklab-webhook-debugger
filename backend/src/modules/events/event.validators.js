import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const eventIdParamsSchema = {
  params: z.object({
    eventId: z.string().regex(objectIdRegex, 'Invalid event identifier'),
  }),
};

export const compareEventsSchema = {
  params: z.object({
    endpointId: z.string().regex(objectIdRegex, 'Invalid endpoint identifier'),
  }),
  query: z.object({
    leftId: z.string().regex(objectIdRegex, 'Invalid leftId event identifier'),
    rightId: z.string().regex(objectIdRegex, 'Invalid rightId event identifier'),
  }),
};

export const listEventsSchema = {
  params: z.object({
    endpointId: z.string().regex(objectIdRegex, 'Invalid endpoint identifier'),
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    method: z
      .enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'])
      .optional(),
    validationStatus: z
      .enum(['not_configured', 'skipped_non_json', 'valid', 'invalid'])
      .optional(),
    signatureStatus: z
      .enum(['not_configured', 'missing', 'valid', 'invalid'])
      .optional(),
    search: z.string().trim().max(100).optional(),
    from: z.string().datetime({ offset: true }).optional(),
    to: z.string().datetime({ offset: true }).optional(),
  }),
};
