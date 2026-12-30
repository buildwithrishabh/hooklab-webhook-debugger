import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const deliveryIdParamsSchema = {
  params: z.object({
    deliveryId: z.string().regex(objectIdRegex, 'Invalid delivery identifier'),
  }),
};

export const eventDeliveriesParamsSchema = {
  params: z.object({
    eventId: z.string().regex(objectIdRegex, 'Invalid event identifier'),
  }),
};

export const replayEventSchema = {
  params: z.object({
    eventId: z.string().regex(objectIdRegex, 'Invalid event identifier'),
  }),
  body: z
    .object({
      targetUrl: z.string().trim().url('targetUrl must be a valid URL').optional(),
    })
    .strict()
    .optional(),
};

export const replayFailedSchema = {
  params: z.object({
    endpointId: z.string().regex(objectIdRegex, 'Invalid endpoint identifier'),
  }),
  body: z
    .object({
      limit: z.coerce.number().int().min(1).max(25).default(25),
      targetUrl: z.string().trim().url('targetUrl must be a valid URL').optional(),
    })
    .strict()
    .optional(),
};

export const listEndpointDeliveriesSchema = {
  params: z.object({
    endpointId: z.string().regex(objectIdRegex, 'Invalid endpoint identifier'),
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.enum(['queued', 'in_progress', 'succeeded', 'failed']).optional(),
  }),
};
