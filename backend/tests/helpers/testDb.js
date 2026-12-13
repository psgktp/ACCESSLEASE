process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_only_jwt_secret_minimum_32_characters_long_12345';
process.env.JWT_EXPIRES_IN = '1h';
process.env.BCRYPT_SALT_ROUNDS = '10';
process.env.AUTH_RATE_LIMIT_MAX = '1000';

import mongoose from 'mongoose';

let expectedDbName = 'accesslease_test';

export async function connectTestDb(suiteName = 'default') {
  expectedDbName = `accesslease_test_${suiteName}`;
  const uri = `mongodb://127.0.0.1:27017/${expectedDbName}`;
  process.env.MONGODB_URI = uri;

  if (mongoose.connection.readyState === 0) {
    await mongoose.connect(uri);
  }
  if (!mongoose.connection.name.startsWith('accesslease_test_')) {
    throw new Error(`Safety abort: connected to '${mongoose.connection.name}'`);
  }
}

export async function clearTestDb() {
  if (mongoose.connection.readyState !== 1) return;
  if (!mongoose.connection.name.startsWith('accesslease_test_')) {
    throw new Error('Safety abort: refusing to clear non-test database');
  }
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((col) => col.deleteMany({})));
}

export async function disconnectTestDb() {
  if (mongoose.connection.readyState !== 0) {
    if (mongoose.connection.name.startsWith('accesslease_test_')) {
      await mongoose.connection.dropDatabase();
    }
    await mongoose.disconnect();
  }
}
