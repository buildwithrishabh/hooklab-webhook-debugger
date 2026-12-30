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

// ================= SINGLETON LOGGER =================
const nodeEnv = process.env.NODE_ENV || 'development';
const level = process.env.LOG_LEVEL || 'info';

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

export const logger = pino({
  level: nodeEnv === 'test' ? 'silent' : level,
  redact: {
    paths: REDACT_PATHS,
    censor: '[REDACTED]',
  },
  base: { service: 'hooklab-api' },
  transport,
});
