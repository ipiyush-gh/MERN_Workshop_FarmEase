import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { memoryDb } from './memoryStore.js';

export async function runInTransaction(workFn) {
  if (env.dbDriver === 'memory') {
    return memoryDb.runTransaction(workFn);
  }

  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await workFn({ mode: 'mongoose', session });
    });
    return result;
  } finally {
    await session.endSession();
  }
}

export function sessionOpts(tx) {
  return tx?.session ? { session: tx.session } : {};
}
