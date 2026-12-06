import {Pool, type PoolClient} from 'pg';

let pool: Pool | undefined;
function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL ausente');
  return pool ??= new Pool({connectionString: url, max: 8, connectionTimeoutMillis: 5000});
}

export function query<T>(sql: string, params: unknown[] = []) {
  return database().query<T & Record<string, unknown>>(sql, params);
}

export async function transaction<T>(work: (db: PoolClient) => Promise<T>) {
  const db = await database().connect();
  try {
    await db.query('BEGIN');
    const result = await work(db);
    await db.query('COMMIT');
    return result;
  } catch (err) {
    await db.query('ROLLBACK');
    throw err;
  } finally {
    db.release();
  }
}

export class Falha extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
