import { createError } from '../lib/errors.js';

// Captures exact raw request body up to maxBytes for webhook ingestion and HMAC checks
export function createRawBodyCapture(maxBytes) {
  return (req, _res, next) => {
    const contentLengthHeader = req.headers['content-length'];
    if (contentLengthHeader) {
      const declaredLength = Number(contentLengthHeader);
      if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
        req.resume();
        return next(
          createError.payloadTooLarge(
            `Webhook payload exceeds maximum size of ${maxBytes} bytes`
          )
        );
      }
    }

    const chunks = [];
    let totalBytes = 0;
    let aborted = false;

    req.on('data', (chunk) => {
      if (aborted) return;
      totalBytes += chunk.length;

      if (totalBytes > maxBytes) {
        aborted = true;
        chunks.length = 0;
        return next(
          createError.payloadTooLarge(
            `Webhook payload exceeds maximum size of ${maxBytes} bytes`
          )
        );
      }

      chunks.push(chunk);
    });

    req.on('end', () => {
      if (aborted) return;
      const buffer = Buffer.concat(chunks); // saare received chunks ko combine karke buffer banaaya gaya hai ismein
      req.rawBodyBuffer = buffer;    // Original binary data
      req.rawBody = buffer.toString('utf8'); // Binary data ko UTF-8 encoding se readable string mein convert karke store kiya.
      req.bodySizeBytes = buffer.length;  // 	Actual body size in bytes
      return next();
    });

    req.on('error', (err) => {
      if (aborted) return;
      aborted = true;
      return next(err);
    });
  };
}
