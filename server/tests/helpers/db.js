import mongoose from 'mongoose';
import { env } from '../../src/config/env.js';

export async function connectTestDB() {
  await mongoose.connect(env.MONGODB_URI_TEST);
  await mongoose.connection.dropDatabase();
}

export async function clearTestDB() {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((collection) => collection.deleteMany({})));
}

export async function disconnectTestDB() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
