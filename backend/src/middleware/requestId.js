import crypto from 'node:crypto';

const SAFE_REQUEST_ID = /^[a-zA-Z0-9_-]{8,64}$/;

// Attach correlation ID to every incoming request
export function requestIdMiddleware(req, res, next) {
  const incomingId = req.get('x-request-id');
  const requestId =
    typeof incomingId === 'string' && SAFE_REQUEST_ID.test(incomingId)
      ? incomingId
      : `req_${crypto.randomUUID().replace(/-/g, '')}`;

  req.id = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}
