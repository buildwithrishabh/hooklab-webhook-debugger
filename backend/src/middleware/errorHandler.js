import { AppError, createError } from '../lib/errors.js';

export function notFoundHandler(req, _res, next) {
  next(createError.notFound(`Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, req, res, _next) {
  let statusCode = 500;
  let code = 'INTERNAL_ERROR';
  let message = 'Internal server error';
  let details;

  // Catch AppError (operational errors thrown by controllers/middleware)
  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details;
  }
  // Catch Zod Validation Error
  else if (err?.name === 'ZodError' || Array.isArray(err?.issues)) {
    const issues = err.issues || [];
    statusCode = 422;
    code = 'VALIDATION_ERROR';
    message = issues[0]?.message || 'Request validation failed';
    details = issues.map((issue) => ({
      field: issue.path?.join('.') || '',
      message: issue.message,
    }));
  }
  // Catch Mongoose Invalid ObjectId (CastError)
  else if (err?.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_ID';
    message = `Invalid resource identifier: ${err.value}`;
  }
  // Catch Mongoose Validation Error
  else if (err?.name === 'ValidationError') {
    const messages = Object.values(err.errors || {}).map((val) => val.message);
    statusCode = 400;
    code = 'VALIDATION_ERROR';
    message = messages.join(', ') || 'Validation failed';
  }
  // Catch Duplicate Key Error (MongoDB E11000)
  else if (err?.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0];
    statusCode = 409;
    code = 'DUPLICATE_KEY';
    message = `Duplicate entry for ${field || 'field'}. Already exists.`;
  }
  // Catch JWT verification / expiration errors
  else if (
    err?.name === 'JsonWebTokenError' ||
    err?.name === 'TokenExpiredError'
  ) {
    statusCode = 401;
    code = 'UNAUTHORIZED';
    message = 'Invalid or expired token';
  }
  // Catch Express body parser errors
  else if (err?.type === 'entity.too.large') {
    statusCode = 413;
    code = 'PAYLOAD_TOO_LARGE';
    message = 'Request payload exceeds allowed size limit';
  } else if (err?.type === 'entity.parse.failed') {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON request body';
  } else if (err?.message === 'Not allowed by CORS') {
    statusCode = 403;
    code = 'CORS_FORBIDDEN';
    message = 'Origin is not allowed by CORS policy';
  }

  if (statusCode >= 500) {
    req.log?.error({ err, requestId: req.id }, 'Unhandled server error');
  } else {
    req.log?.warn(
      { code, statusCode, message, requestId: req.id },
      'Operational request error'
    );
  }

  const errorBody = {
    code,
    message,
    ...(details !== undefined ? { details } : {}),
  };

  res.status(statusCode).json({
    success: false,
    error: errorBody,
    requestId: req.id,
  });
}
