import mongoose from 'mongoose';
import { getEnv } from './env.js';
import { logger } from './logger.js';

const READY_STATE_LABEL = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

// ================= CONNECT / DISCONNECT =================
export async function connectMongo() {
  const env = getEnv();
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGO_URI, {
    serverSelectionTimeoutMS: 5000,
  });
  logger.info('MongoDB connected successfully');
  return mongoose.connection;
}

export async function disconnectMongo() {
  if (mongoose.connection.readyState === 0) {
    return;
  }
  await mongoose.connection.close();
  logger.info('MongoDB connection closed.');
}

// ================= HEALTH CHECK =================
export async function pingMongo() {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return {
      status: 'down',
      state: READY_STATE_LABEL[mongoose.connection.readyState] ?? 'unknown',
    };
  }

  try {
    await mongoose.connection.db.admin().ping();
    return { status: 'up', state: 'connected' };
  } catch (error) {
    return { status: 'down', state: 'error', error: error.message };
  }
}
