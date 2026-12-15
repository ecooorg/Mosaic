type QueryConfig = { text: string; values?: unknown[] };
type PGliteResult = { rows: unknown[]; rowCount?: number; command?: string; fields?: unknown[] };
type PGliteLike = {
  query(text: string, values?: unknown[]): Promise<PGliteResult>;
  close(): Promise<void>;
};
type PgQueryInput = string | QueryConfig;

class AsyncMutex {
  private tail: Promise<void> = Promise.resolve();

  async acquire(): Promise<() => void> {
    let releaseCurrent!: () => void;
    const current = new Promise<void>((resolve) => { releaseCurrent = resolve; });
    const previous = this.tail;
    this.tail = previous.then(() => current);
    await previous;
    return releaseCurrent;
  }
}

function normalizeQuery(input: PgQueryInput, values?: unknown[]): { text: string; values?: unknown[] } {
  if (typeof input === 'string') return { text: input, values };
  if (!input || typeof input.text !== 'string') throw new TypeError('A SQL query string or query config is required.');
  return { text: input.text, values: input.values };
}

/**
 * A deliberately single-connection, serialized node-postgres Pool-shaped adapter.
 * It is intended for one bounded worker process with one PGlite instance, not
 * concurrent web-server traffic or cross-process locking.
 */
export function createPGlitePool(db: PGliteLike) {
  const mutex = new AsyncMutex();
  let closed = false;

  function assertOpen() {
    if (closed) throw new Error('PGlite pool is closed.');
  }

  async function query(input: PgQueryInput, values?: unknown[]): Promise<PGliteResult> {
    const release = await mutex.acquire();
    try {
      assertOpen();
      const normalized = normalizeQuery(input, values);
      return await db.query(normalized.text, normalized.values);
    } finally {
      release();
    }
  }

  async function connect() {
    const releaseLock = await mutex.acquire();
    try { assertOpen(); } catch (error) { releaseLock(); throw error; }
    let released = false;
    return {
      query: async (input: PgQueryInput, values?: unknown[]) => {
        if (released) throw new Error('PGlite client is released.');
        assertOpen();
        const normalized = normalizeQuery(input, values);
        return db.query(normalized.text, normalized.values);
      },
      release: () => {
        if (released) return;
        released = true;
        releaseLock();
      },
    };
  }

  async function end() {
    const release = await mutex.acquire();
    try {
      if (closed) return;
      closed = true;
      await db.close();
    } finally {
      release();
    }
  }

  return Object.freeze({ query, connect, end });
}
