export class AppError extends Error {
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', details } = {}) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = statusCode < 500;
    Error.captureStackTrace(this, this.constructor);
  }
}

export const createError = {
  badRequest: (message = 'Bad request', details) =>
    new AppError(message, { statusCode: 400, code: 'BAD_REQUEST', details }),
  unauthorized: (message = 'Unauthorized') =>
    new AppError(message, { statusCode: 401, code: 'UNAUTHORIZED' }),
  forbidden: (message = 'Forbidden') =>
    new AppError(message, { statusCode: 403, code: 'FORBIDDEN' }),
  notFound: (message = 'Resource not found') =>
    new AppError(message, { statusCode: 404, code: 'NOT_FOUND' }),
  conflict: (message = 'Conflict', details) =>
    new AppError(message, { statusCode: 409, code: 'CONFLICT', details }),
  gone: (message = 'Resource is no longer available') =>
    new AppError(message, { statusCode: 410, code: 'GONE' }),
  payloadTooLarge: (message = 'Payload too large') =>
    new AppError(message, { statusCode: 413, code: 'PAYLOAD_TOO_LARGE' }),
  validation: (message = 'Request validation failed', details) =>
    new AppError(message, { statusCode: 422, code: 'VALIDATION_ERROR', details }),
  serviceUnavailable: (message = 'Service unavailable', details) =>
    new AppError(message, { statusCode: 503, code: 'SERVICE_UNAVAILABLE', details }),
};
