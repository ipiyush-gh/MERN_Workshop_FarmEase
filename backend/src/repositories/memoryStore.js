function cloneValue(val) {
  if (val === undefined || val === null) return val;
  return structuredClone(val);
}

class MemoryDb {
  constructor() {
    this.reset();
  }

  reset() {
    this.collections = {
      organizations: [],
      users: [],
      memberships: [],
      staff_assignments: [],
      sessions: [],
      otp_challenges: [],
      centres: [],
      slots: [],
      bookings: [],
      procurements: [],
      payments: [],
      audit_events: [],
      outbox_jobs: [],
    };
    this._txChain = Promise.resolve();
  }

  snapshot() {
    return cloneValue(this.collections);
  }

  restore(snap) {
    this.collections = snap;
  }

  async runTransaction(fn) {
    // Serialize transactional critical sections so atomic conditional updates
    // in concurrency tests match MongoDB document locking / WriteConflict behavior.
    const previous = this._txChain;
    let release;
    this._txChain = new Promise((resolve) => {
      release = resolve;
    });

    await previous;
    const snap = this.snapshot();
    try {
      const result = await fn({ mode: 'memory' });
      return result;
    } catch (err) {
      this.restore(snap);
      throw err;
    } finally {
      release();
    }
  }
}

export const memoryDb = new MemoryDb();
