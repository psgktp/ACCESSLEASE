import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

/**
 * Connect to MongoDB using the configured URI.
 * @param {string} uri
 * @returns {Promise<typeof mongoose>}
 */
export async function connectDatabase(uri) {
  if (!uri) {
    throw new Error('MONGODB_URI is required to connect to MongoDB.');
  }

  mongoose.set('strictQuery', true);
  return mongoose.connect(uri);
}

/**
 * Return current Mongoose connection state for the public health endpoint.
 */
export function getDatabaseStatus() {
  const { readyState } = mongoose.connection;
  return {
    status: READY_STATE_LABELS[readyState] || 'unknown',
    readyState,
  };
}
