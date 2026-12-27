import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

const httpUrlSchema = z
  .string()
  .trim()
  .url('destinationUrl must be a valid URL')
  .refine(
    (val) => {
      try {
        const protocol = new URL(val).protocol;
        return protocol === 'http:' || protocol === 'https:';
      } catch {
        return false;
      }
    },
    { message: 'destinationUrl must use http or https protocol' }
  );

const validationRuleSchema = z
  .object({
    field: z.string().trim().min(1).max(200),
    type: z.enum(['string', 'number', 'boolean', 'object', 'array']),
    required: z.boolean().optional().default(true),
    enum: z.array(z.any()).max(50).optional(),
  })
  .strict();

const signatureConfigInputSchema = z
  .object({
    enabled: z.boolean().optional(),
    headerName: z.string().trim().min(1).max(100).toLowerCase().optional(),
  })
  .strict();

export const endpointIdParamsSchema = {
  params: z.object({
    endpointId: z
      .string()
      .regex(objectIdRegex, 'Invalid endpoint identifier'),
  }),
};

export const createEndpointSchema = {
  body: z
    .object({
      name: z.string().trim().min(1, 'Name is required').max(100),
      description: z.string().trim().max(500).optional(),
      destinationUrl: httpUrlSchema.nullable().optional(),
      signatureConfig: signatureConfigInputSchema.optional(),
      validationRules: z.array(validationRuleSchema).max(50).optional(),
      retentionDays: z.number().int().min(1).max(90).optional(),
    })
    .strict(),
};

export const updateEndpointSchema = {
  params: endpointIdParamsSchema.params,
  body: z
    .object({
      name: z.string().trim().min(1).max(100).optional(),
      description: z.string().trim().max(500).optional(),
      destinationUrl: httpUrlSchema.nullable().optional(),
      isEnabled: z.boolean().optional(),
      signatureConfig: signatureConfigInputSchema.optional(),
      validationRules: z.array(validationRuleSchema).max(50).optional(),
      retentionDays: z.number().int().min(1).max(90).optional(),
    })
    .strict()
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
};

export const toggleEndpointSchema = {
  params: endpointIdParamsSchema.params,
  body: z
    .object({
      isEnabled: z.boolean(),
    })
    .strict(),
};
