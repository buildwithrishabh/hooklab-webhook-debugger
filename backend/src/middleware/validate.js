import { createError } from '../lib/errors.js';

export const validate = (schema) => (req, _res, next) => {
  try {
    if (!schema) {
      return next();
    }

    // Validate params, query, or body if provided
    if (schema.params) req.params = schema.params.parse(req.params);
    if (schema.query) req.query = schema.query.parse(req.query);
    if (schema.body) req.body = schema.body.parse(req.body);

    // If a direct Zod schema is passed for body
    if (typeof schema.parse === 'function') {
      req.body = schema.parse(req.body);
    }

    return next();
  } catch (error) {
    const issues = error.issues || [];
    const details = issues.map((issue) => ({
      field: issue.path?.join('.') || '',
      message: issue.message,
    }));

    return next(
      createError.validation(
        issues[0]?.message || 'Request validation failed',
        details
      )
    );
  }
};
