import pino from 'pino';

// ================= REDACTION =================
const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'res.headers["set-cookie"]',
  '*.password',
  '*.passwordHash',
  '*.refreshToken',
  '*.secret',
  '*.secretEncrypted',
  '*.secretOnce',
];

// ================= LOGGER FACTORY =================
export function createLogger({ level = 'info', nodeEnv = 'development' } = {}) {
  // Pretty colorized output in development, raw JSON in production
  const transport =
    nodeEnv === 'development'
      ? {
          target: 'pino-pretty',
          options: {
            colorize: true,
            translateTime: 'SYS:standard',
            ignore: 'pid,hostname',
          },
        }
      : undefined;

  return pino({
    level: nodeEnv === 'test' ? 'silent' : level,
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
    base: { service: 'hooklab-api' },
    transport,
  });
}
