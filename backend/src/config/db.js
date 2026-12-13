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
 * Return current Mongoose connection state and database name.
 */
export function getDatabaseStatus() {
  const { readyState, name, host, port } = mongoose.connection;
  return {
    status: READY_STATE_LABELS[readyState] || 'unknown',
    readyState,
    database: name || null,
    host: host || null,
    port: port || null,
  };
}
