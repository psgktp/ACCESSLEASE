process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_jwt_secret_minimum_32_characters_long_12345';
process.env.JWT_EXPIRES_IN = '1d';
process.env.JWT_ADMIN_EXPIRES_IN = '7d';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.AUTH_RATE_LIMIT_MAX = '1000';

import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';

let expectedDbName;

function assertTestDatabase() {
  const { name, host, port } = mongoose.connection;
  if (!expectedDbName || name !== expectedDbName || host !== '127.0.0.1' || port !== 27017) {
    throw new Error('Safety abort: connection is outside the test database assigned to this process');
  }
}

export async function connectTestDb(suiteName = 'default') {
  if (!/^[a-z0-9_]{1,20}$/.test(suiteName) || expectedDbName || mongoose.connection.readyState !== 0) {
    throw new Error('Test database requires a valid suite name and a fresh connection');
  }
  expectedDbName = `accesslease_test_${suiteName}_${randomBytes(10).toString('hex')}`;
  await mongoose.connect(`mongodb://127.0.0.1:27017/${expectedDbName}`, { serverSelectionTimeoutMS: 5000 });
  assertTestDatabase();
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export async function clearTestDb() {
  if (mongoose.connection.readyState !== 1) return;
  assertTestDatabase();
  await Promise.all(Object.values(mongoose.connection.collections).map((col) => col.deleteMany({})));
}

export async function disconnectTestDb() {
  try {
    if (mongoose.connection.readyState === 1) {
      assertTestDatabase();
      await mongoose.connection.dropDatabase();
    }
  } finally {
    await mongoose.disconnect();
    expectedDbName = undefined;
  }
}
