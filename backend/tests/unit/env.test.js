import { describe, expect, it } from 'vitest';
import { validateEnv } from '../../src/config/env.js';

const baseValidEnv = {
  NODE_ENV: 'test',
  HOST: '127.0.0.1',
  PORT: '4000',
  LOG_LEVEL: 'silent',
  CORS_ORIGIN: 'http://localhost:5173,https://app.example.com',
  MONGO_URI: 'mongodb://localhost:27017/hooklab_test',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'a'.repeat(32),
  SECRET_ENCRYPTION_KEY: '0'.repeat(64),
};

describe('validateEnv', () => {
  it('parses valid environment configuration and splits CORS origins', () => {
    const parsed = validateEnv(baseValidEnv);

    expect(parsed.PORT).toBe(4000);
    expect(parsed.CORS_ORIGIN).toEqual([
      'http://localhost:5173',
      'https://app.example.com',
    ]);
    expect(parsed.MAX_WEBHOOK_BODY_BYTES).toBe(1_048_576);
    expect(parsed.ALLOW_LOCAL_REPLAY_TARGETS).toBe(false);
  });

  it('throws when JWT_ACCESS_SECRET is shorter than 32 characters', () => {
    expect(() =>
      validateEnv({ ...baseValidEnv, JWT_ACCESS_SECRET: 'too-short' })
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('throws when SECRET_ENCRYPTION_KEY is not a 64-char hex string', () => {
    expect(() =>
      validateEnv({ ...baseValidEnv, SECRET_ENCRYPTION_KEY: 'not-hex' })
    ).toThrow(/SECRET_ENCRYPTION_KEY/);
  });

  it('throws when required database URLs are missing', () => {
    const { MONGO_URI: _, ...withoutMongo } = baseValidEnv;
    expect(() => validateEnv(withoutMongo)).toThrow(/MONGO_URI/);
  });

  it('throws when PORT is out of range', () => {
    expect(() => validateEnv({ ...baseValidEnv, PORT: '99999' })).toThrow(/PORT/);
  });
});
